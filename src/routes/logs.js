const express = require('express');
const prisma = require('../config/db');
const { requireAuth, requireDepartment } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

/* ---------------- Editing / Video Editor ---------------- */
router.post('/editing', requireDepartment('EDITING', 'VIDEO_EDITOR'), async (req, res) => {
  const log = await prisma.editingLog.create({ data: { ...req.body, userId: req.user.id } });
  res.status(201).json({ log });
});
router.get('/editing/today', requireDepartment('EDITING', 'VIDEO_EDITOR', 'FOUNDER'), async (req, res) => {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const logs = await prisma.editingLog.findMany({ where: { userId: req.user.id, createdAt: { gte: start } } });
  res.json({ logs });
});

/* ---------------- Social Media ---------------- */
router.post('/social', requireDepartment('SOCIAL_MEDIA_MANAGER'), async (req, res) => {
  const log = await prisma.socialLog.create({ data: { ...req.body, userId: req.user.id } });
  res.status(201).json({ log });
});
router.get('/social/today', requireDepartment('SOCIAL_MEDIA_MANAGER', 'FOUNDER'), async (req, res) => {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const logs = await prisma.socialLog.findMany({ where: { userId: req.user.id, createdAt: { gte: start } } });
  res.json({ logs });
});

/* ---------------- Co-Founder Journal ---------------- */
router.post('/journal', requireDepartment('CO_FOUNDER'), async (req, res) => {
  const entry = await prisma.coFounderJournal.create({ data: { ...req.body, userId: req.user.id } });
  res.status(201).json({ entry });
});
router.get('/journal/history', requireDepartment('CO_FOUNDER', 'FOUNDER'), async (req, res) => {
  const entries = await prisma.coFounderJournal.findMany({
    where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 30,
  });
  res.json({ entries });
});

module.exports = router;
