const PDFDocument = require('pdfkit');

const GOLD = '#B8912E'; // print-safe darker gold
const INK = '#111111';
const MUTED = '#666666';

/**
 * Renders a branded PDF report to a Buffer.
 * @param {object} opts
 * @param {string} opts.employeeName
 * @param {string} opts.department
 * @param {string} opts.periodLabel   e.g. "24 Jul 2026" or "Week 29, 2026"
 * @param {string} opts.reportType    "Daily" | "Weekly" | "Monthly" | "Attendance"
 * @param {object} opts.attendance    { status, loginTime, logoutTime, workingHrs }
 * @param {Array<{label:string, value:string}>} opts.summaryStats
 * @param {Array<{title:string, rows:Array<Array<string>>, headers:Array<string>}>} opts.tables
 * @param {string} [opts.notes]
 */
function buildReportPdf(opts) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 42 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // ---- Letterhead ----
    doc.rect(0, 0, doc.page.width, 70).fill('#0B0B0B');
    doc.fillColor(GOLD).fontSize(20).font('Helvetica-Bold').text('KASHI CORE PR', 42, 24);
    doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica').text(
      `${opts.reportType.toUpperCase()} REPORT`, 42, 46, { characterSpacing: 1.5 }
    );
    doc.fillColor(INK);
    doc.moveDown(3);

    // ---- Meta block ----
    doc.moveTo(42, 90).lineTo(doc.page.width - 42, 90).strokeColor(GOLD).lineWidth(1).stroke();
    doc.fontSize(11).font('Helvetica-Bold').text(opts.employeeName, 42, 100);
    doc.fontSize(9).font('Helvetica').fillColor(MUTED)
      .text(`${opts.department}  ·  ${opts.periodLabel}`, 42, 116);
    doc.fillColor(INK);

    let y = 145;

    // ---- Attendance block ----
    if (opts.attendance) {
      doc.fontSize(11).font('Helvetica-Bold').text('Attendance', 42, y);
      y += 16;
      const a = opts.attendance;
      const line = `Status: ${a.status || '—'}   |   Login: ${a.loginTime || '—'}   |   Logout: ${a.logoutTime || '—'}   |   Working Hours: ${a.workingHrs ?? '—'}`;
      doc.fontSize(9.5).font('Helvetica').fillColor(MUTED).text(line, 42, y, { width: doc.page.width - 84 });
      doc.fillColor(INK);
      y += 26;
    }

    // ---- Summary stats ----
    if (opts.summaryStats && opts.summaryStats.length) {
      doc.fontSize(11).font('Helvetica-Bold').text('Summary', 42, y);
      y += 16;
      const colWidth = (doc.page.width - 84) / Math.min(opts.summaryStats.length, 4);
      opts.summaryStats.slice(0, 4).forEach((s, i) => {
        const x = 42 + i * colWidth;
        doc.fontSize(8.5).font('Helvetica').fillColor(MUTED).text(s.label.toUpperCase(), x, y, { characterSpacing: 0.6 });
        doc.fontSize(15).font('Helvetica-Bold').fillColor(INK).text(String(s.value), x, y + 12);
      });
      y += 46;
    }

    // ---- Tables ----
    (opts.tables || []).forEach((table) => {
      if (y > doc.page.height - 160) { doc.addPage(); y = 42; }
      doc.fontSize(11).font('Helvetica-Bold').fillColor(INK).text(table.title, 42, y);
      y += 16;

      const colCount = table.headers.length;
      const colW = (doc.page.width - 84) / colCount;

      doc.fontSize(8).font('Helvetica-Bold').fillColor(MUTED);
      table.headers.forEach((h, i) => doc.text(h.toUpperCase(), 42 + i * colW, y, { width: colW - 6 }));
      y += 14;
      doc.moveTo(42, y).lineTo(doc.page.width - 42, y).strokeColor('#dddddd').lineWidth(0.5).stroke();
      y += 6;

      doc.font('Helvetica').fontSize(8.5).fillColor(INK);
      table.rows.forEach((row) => {
        if (y > doc.page.height - 80) { doc.addPage(); y = 42; }
        row.forEach((cell, i) => doc.text(String(cell ?? '—'), 42 + i * colW, y, { width: colW - 6 }));
        y += 16;
      });
      y += 14;
    });

    // ---- Notes ----
    if (opts.notes) {
      if (y > doc.page.height - 120) { doc.addPage(); y = 42; }
      doc.fontSize(11).font('Helvetica-Bold').text('Notes', 42, y);
      y += 16;
      doc.fontSize(9.5).font('Helvetica').fillColor(MUTED).text(opts.notes, 42, y, { width: doc.page.width - 84 });
    }

    // ---- Footer ----
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      doc.fontSize(7.5).fillColor('#999999').text(
        `Kashi Core PR — Generated ${new Date().toLocaleString()} — Page ${i + 1} of ${range.count}`,
        42, doc.page.height - 34, { width: doc.page.width - 84, align: 'center' }
      );
    }

    doc.end();
  });
}

module.exports = { buildReportPdf };
