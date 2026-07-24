const express = require('express');
const prisma = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

// GET /api/attendance/me?month=2026-07
router.get('/me', async (req, res) => {
  const { month } = req.query;
  let where = { userId: req.user.id };

  if (month) {
    const [y, m] = month.split('-').map(Number);
    const start = new Date(y, m - 1, 1);
    const end = new Date(y, m, 0, 23, 59, 59);
    where.date = { gte: start, lte: end };
  }

  const records = await prisma.attendance.findMany({ where, orderBy: { date: 'desc' } });
  res.json({ records });
});

// POST /api/attendance/logout  — records logout time + working hours, triggers report (see reports.js)
router.post('/logout', async (req, res) => {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const now = new Date();

  const record = await prisma.attendance.findUnique({
    where: { userId_date: { userId: req.user.id, date: today } },
  });
  if (!record) return res.status(400).json({ error: 'No login recorded for today' });

  const hrs = record.loginTime ? (now - new Date(record.loginTime)) / 3600000 : null;

  const updated = await prisma.attendance.update({
    where: { id: record.id },
    data: { logoutTime: now, workingHrs: hrs ? Math.round(hrs * 100) / 100 : null },
  });

  res.json({ attendance: updated });
});

module.exports = router;
