const express = require('express');
const { z } = require('zod');
const prisma = require('../config/db');
const { requireAuth, requireDepartment } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth, requireDepartment('SALES', 'FOUNDER', 'CO_FOUNDER'));

const leadSchema = z.object({
  clientName: z.string().min(1),
  phone: z.string().min(5),
  businessName: z.string().optional(),
  businessAddress: z.string().optional(),
  websiteUrl: z.string().url().optional().or(z.literal('')),
  googleMapsLink: z.string().optional(),
  instagramLink: z.string().optional(),
  facebookLink: z.string().optional(),
  contactPerson: z.string().optional(),
  businessCategory: z.string().optional(),
  leadSource: z.string().optional(),
  callTime: z.string().datetime().optional(),
  callDurationMins: z.number().int().optional(),
  callStatus: z.enum(['INTERESTED','NOT_INTERESTED','CALL_BACK','MEETING_FIXED','FOLLOW_UP_REQUIRED']).optional(),
  budget: z.string().optional(),
  priority: z.enum(['HIGH','MEDIUM','LOW']).optional(),
  notes: z.string().optional(),
  nextFollowUp: z.string().datetime().optional(),
});

// POST /api/sales/leads
router.post('/leads', async (req, res) => {
  const parsed = leadSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });

  const lead = await prisma.salesLead.create({
    data: { ...parsed.data, userId: req.user.id },
  });
  res.status(201).json({ lead });
});

// GET /api/sales/leads?date=2026-07-24  (defaults to today, own leads unless Founder/Co-Founder)
router.get('/leads', async (req, res) => {
  const { date } = req.query;
  const day = date ? new Date(date) : new Date();
  const start = new Date(day.setHours(0, 0, 0, 0));
  const end = new Date(day.setHours(23, 59, 59, 999));

  const isManager = ['FOUNDER', 'CO_FOUNDER'].includes(req.user.department);
  const where = { createdAt: { gte: start, lte: end }, ...(isManager ? {} : { userId: req.user.id }) };

  const leads = await prisma.salesLead.findMany({ where, orderBy: { createdAt: 'desc' } });
  res.json({ leads });
});

// GET /api/sales/stats/today
router.get('/stats/today', async (req, res) => {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(); end.setHours(23, 59, 59, 999);

  const leads = await prisma.salesLead.findMany({
    where: { userId: req.user.id, createdAt: { gte: start, lte: end } },
  });

  const calls = leads.length;
  const interested = leads.filter((l) => l.callStatus === 'INTERESTED').length;
  const meetings = leads.filter((l) => l.callStatus === 'MEETING_FIXED').length;
  const rejected = leads.filter((l) => l.callStatus === 'NOT_INTERESTED').length;
  const pending = leads.filter((l) => ['CALL_BACK', 'FOLLOW_UP_REQUIRED'].includes(l.callStatus)).length;
  const conversionRate = calls ? Math.round((meetings / calls) * 1000) / 10 : 0;

  res.json({ calls, interested, meetings, rejected, pending, conversionRate });
});

// GET /api/sales/leaderboard  (Founder/Co-Founder/Sales team view — this month's meetings booked, by user)
router.get('/leaderboard', async (req, res) => {
  const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0);

  const leads = await prisma.salesLead.findMany({
    where: { createdAt: { gte: start }, callStatus: 'MEETING_FIXED' },
    include: { user: { select: { fullName: true, department: true } } },
  });

  const tally = {};
  for (const l of leads) {
    if (l.user.department !== 'SALES') continue;
    tally[l.user.fullName] = (tally[l.user.fullName] || 0) + 1;
  }
  const leaderboard = Object.entries(tally)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  res.json({ leaderboard });
});

module.exports = router;
