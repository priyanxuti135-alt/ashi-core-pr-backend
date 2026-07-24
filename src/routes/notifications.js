const express = require('express');
const prisma = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

// GET /api/notifications
router.get('/', async (req, res) => {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 50,
  });
  res.json({ notifications });
});

// PATCH /api/notifications/:id/read
router.patch('/:id/read', async (req, res) => {
  const notification = await prisma.notification.update({
    where: { id: req.params.id }, data: { read: true },
  });
  res.json({ notification });
});

// POST /api/notifications/leave-request  { startDate, endDate, reason }
router.post('/leave-request', async (req, res) => {
  const { startDate, endDate, reason } = req.body;
  if (!startDate || !endDate) return res.status(400).json({ error: 'startDate and endDate are required' });

  const request = await prisma.leaveRequest.create({
    data: { userId: req.user.id, startDate: new Date(startDate), endDate: new Date(endDate), reason },
  });
  res.status(201).json({ request });
});

module.exports = router;
