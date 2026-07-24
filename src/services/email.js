const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 465),
  secure: process.env.SMTP_SECURE !== 'false',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const BRAND = {
  gold: '#D4AF37',
  black: '#0B0B0B',
};

function wrapHtml(title, bodyHtml) {
  return `
  <div style="background:${BRAND.black};padding:32px;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:#131313;border:1px solid #2a2a26;border-radius:12px;padding:28px;color:#f5f3ee;">
      <div style="border-bottom:2px solid ${BRAND.gold};padding-bottom:14px;margin-bottom:18px;">
        <h1 style="margin:0;font-size:20px;color:${BRAND.gold};">Kashi Core PR</h1>
        <p style="margin:4px 0 0;font-size:12px;color:#a8a49a;">${title}</p>
      </div>
      ${bodyHtml}
      <p style="margin-top:24px;font-size:11px;color:#6b675e;">This is an automated message from the Kashi Core PR internal platform.</p>
    </div>
  </div>`;
}

/**
 * Sends the OTP + login request details to the company inbox.
 * The employee never receives the code by email — the admin relays it manually.
 */
async function sendOtpToAdmin({ fullName, email, department, code, requestedAt }) {
  const html = wrapHtml('New Login Verification Request', `
    <table style="width:100%;font-size:14px;">
      <tr><td style="padding:6px 0;color:#a8a49a;">Employee</td><td style="padding:6px 0;">${fullName}</td></tr>
      <tr><td style="padding:6px 0;color:#a8a49a;">Department</td><td style="padding:6px 0;">${department}</td></tr>
      <tr><td style="padding:6px 0;color:#a8a49a;">Employee Email</td><td style="padding:6px 0;">${email}</td></tr>
      <tr><td style="padding:6px 0;color:#a8a49a;">Requested At</td><td style="padding:6px 0;">${requestedAt.toLocaleString()}</td></tr>
    </table>
    <div style="margin-top:18px;padding:14px;background:rgba(212,175,55,.1);border:1px solid ${BRAND.gold};border-radius:8px;text-align:center;">
      <span style="font-size:12px;color:#a8a49a;letter-spacing:.08em;text-transform:uppercase;">Verification Code</span>
      <div style="font-size:32px;letter-spacing:.3em;color:${BRAND.gold};font-weight:bold;margin-top:6px;">${code}</div>
    </div>
    <p style="font-size:12.5px;color:#a8a49a;margin-top:16px;">Share this code with the employee directly (call, WhatsApp, in person). Do not forward this email.</p>
  `);

  return transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: process.env.COMPANY_INBOX,
    subject: `[OTP] Login request — ${fullName} (${department})`,
    html,
  });
}

/**
 * Emails a generated report PDF (buffer) to the company inbox.
 */
async function sendReportEmail({ fullName, department, periodLabel, reportType, pdfBuffer, filename }) {
  const html = wrapHtml(`${reportType} Report`, `
    <table style="width:100%;font-size:14px;">
      <tr><td style="padding:6px 0;color:#a8a49a;">Employee</td><td style="padding:6px 0;">${fullName}</td></tr>
      <tr><td style="padding:6px 0;color:#a8a49a;">Department</td><td style="padding:6px 0;">${department}</td></tr>
      <tr><td style="padding:6px 0;color:#a8a49a;">Period</td><td style="padding:6px 0;">${periodLabel}</td></tr>
    </table>
    <p style="font-size:13px;color:#d7d3c9;margin-top:14px;">The full report is attached as a PDF.</p>
  `);

  return transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: process.env.COMPANY_INBOX,
    subject: `[${reportType} Report] ${fullName} — ${periodLabel}`,
    html,
    attachments: [{ filename, content: pdfBuffer }],
  });
}

async function verifyTransport() {
  return transporter.verify();
}

module.exports = { sendOtpToAdmin, sendReportEmail, verifyTransport };
