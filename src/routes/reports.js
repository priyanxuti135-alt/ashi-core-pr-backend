const express = require('express');
const prisma = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { buildReportPdf } = require('../services/pdf');
const { sendReportEmail } = require('../services/email');

const router = express.Router();
router.use(requireAuth);

/**
 * Pulls today's activity for the logged-in user's department and shapes it
 * into the generic { summaryStats, tables, notes } structure the PDF builder expects.
 */
async function gatherTodayData(user) {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(); end.setHours(23, 59, 59, 999);
  const where = { userId: user.id, createdAt: { gte: start, lte: end } };

  switch (user.department) {
    case 'SALES': {
      const leads = await prisma.salesLead.findMany({ where });
      return {
        summaryStats: [
          { label: 'Calls', value: leads.length },
          { label: 'Interested', value: leads.filter((l) => l.callStatus === 'INTERESTED').length },
          { label: 'Meetings', value: leads.filter((l) => l.callStatus === 'MEETING_FIXED').length },
          { label: 'Pending', value: leads.filter((l) => ['CALL_BACK','FOLLOW_UP_REQUIRED'].includes(l.callStatus)).length },
        ],
        tables: [{
          title: 'Client Calls',
          headers: ['Client', 'Phone', 'Category', 'Status', 'Priority'],
          rows: leads.map((l) => [l.clientName, l.phone, l.businessCategory, l.callStatus, l.priority]),
        }],
      };
    }
    case 'EDITING':
    case 'VIDEO_EDITOR': {
      const logs = await prisma.editingLog.findMany({ where });
      return {
        summaryStats: [{ label: 'Projects', value: logs.length }],
        tables: [{
          title: 'Projects Today',
          headers: ['Project', 'Client', 'Type', 'Software', 'Export Status'],
          rows: logs.map((l) => [l.projectName, l.clientName, l.videoType, l.softwareUsed, l.exportStatus]),
        }],
      };
    }
    case 'SOCIAL_MEDIA_MANAGER': {
      const logs = await prisma.socialLog.findMany({ where });
      const sum = (k) => logs.reduce((a, l) => a + (l[k] || 0), 0);
      return {
        summaryStats: [
          { label: 'Posts', value: sum('postsCreated') },
          { label: 'Reels', value: sum('reelsCreated') },
          { label: 'Reach', value: sum('reach') },
          { label: 'New Followers', value: sum('followersGained') },
        ],
        tables: [{
          title: 'Content Logged',
          headers: ['Client', 'Campaign', 'Posts', 'Reels', 'Reach'],
          rows: logs.map((l) => [l.clientName, l.campaignName, l.postsCreated, l.reelsCreated, l.reach]),
        }],
      };
    }
    case 'CO_FOUNDER': {
      const entries = await prisma.coFounderJournal.findMany({ where });
      const e = entries[0];
      return {
        summaryStats: [],
        tables: [],
        notes: e ? `Today's work: ${e.todaysWork || '—'}\n\nDecisions: ${e.decisions || '—'}\n\nFuture plans: ${e.futurePlans || '—'}` : 'No journal entry logged today.',
      };
    }
    default:
      return { summaryStats: [], tables: [] };
  }
}

// POST /api/reports/generate  { type: "Daily" | "Weekly" | "Monthly" }
router.post('/generate', async (req, res) => {
  const type = req.body.type || 'Daily';
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  const attendanceRow = await prisma.attendance.findFirst({
    where: { userId: user.id }, orderBy: { date: 'desc' },
  });

  const data = await gatherTodayData(user);
  const periodLabel = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

  const pdfBuffer = await buildReportPdf({
    employeeName: user.fullName,
    department: user.department,
    periodLabel,
    reportType: type,
    attendance: attendanceRow ? {
      status: attendanceRow.status,
      loginTime: attendanceRow.loginTime?.toLocaleTimeString(),
      logoutTime: attendanceRow.logoutTime?.toLocaleTimeString(),
      workingHrs: attendanceRow.workingHrs,
    } : null,
    summaryStats: data.summaryStats,
    tables: data.tables,
    notes: data.notes,
  });

  const filename = `${user.fullName.replace(/\s+/g, '_')}_${type}_${Date.now()}.pdf`;

  try {
    await sendReportEmail({
      fullName: user.fullName,
      department: user.department,
      periodLabel,
      reportType: type,
      pdfBuffer,
      filename,
    });
  } catch (err) {
    console.error('Report email failed:', err.message);
    return res.status(502).json({ error: 'Report generated but email delivery failed.' });
  }

  await prisma.report.create({
    data: {
      userId: user.id,
      type: type.toUpperCase(),
      periodLabel,
      emailedTo: process.env.COMPANY_INBOX,
      emailedAt: new Date(),
    },
  });

  res.json({ message: `${type} report generated and emailed to ${process.env.COMPANY_INBOX}` });
});

// GET /api/reports/history
router.get('/history', async (req, res) => {
  const reports = await prisma.report.findMany({
    where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 30,
  });
  res.json({ reports });
});

module.exports = router;
