const express = require('express');
const { z } = require('zod');
const prisma = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth, requireRole('ADMIN'));

// GET /api/admin/employees
router.get('/employees', async (req, res) => {
  const employees = await prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    select: { id: true, fullName: true, email: true, department: true, role: true, active: true, createdAt: true },
  });
  res.json({ employees });
});

const updateSchema = z.object({
  fullName: z.string().optional(),
  department: z.string().optional(),
  role: z.enum(['EMPLOYEE', 'ADMIN']).optional(),
  active: z.boolean().optional(),
});

// PATCH /api/admin/employees/:id
router.patch('/employees/:id', async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

  const user = await prisma.user.update({ where: { id: req.params.id }, data: parsed.data });
  await prisma.auditLog.create({
    data: { userId: req.user.id, action: 'UPDATE_EMPLOYEE', detail: JSON.stringify(parsed.data), ip: req.ip },
  });
  res.json({ user });
});

// DELETE /api/admin/employees/:id
router.delete('/employees/:id', async (req, res) => {
  await prisma.user.update({ where: { id: req.params.id }, data: { active: false } });
  await prisma.auditLog.create({
    data: { userId: req.user.id, action: 'DEACTIVATE_EMPLOYEE', detail: req.params.id, ip: req.ip },
  });
  res.json({ message: 'Employee deactivated' });
});

// GET /api/admin/attendance/live  — who's currently logged in today
router.get('/attendance/live', async (req, res) => {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const records = await prisma.attendance.findMany({
    where: { date: start },
    include: { user: { select: { fullName: true, department: true } } },
  });
  res.json({ records });
});

// GET /api/admin/leave-requests
router.get('/leave-requests', async (req, res) => {
  const requests = await prisma.leaveRequest.findMany({
    where: { status: 'PENDING' },
    include: { user: { select: { fullName: true, department: true } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ requests });
});

// PATCH /api/admin/leave-requests/:id  { status: "APPROVED" | "REJECTED" }
router.patch('/leave-requests/:id', async (req, res) => {
  const { status } = req.body;
  if (!['APPROVED', 'REJECTED'].includes(status)) return res.status(400).json({ error: 'Invalid status' });

  const updated = await prisma.leaveRequest.update({
    where: { id: req.params.id },
    data: { status, decidedAt: new Date(), decidedBy: req.user.id },
  });
  res.json({ request: updated });
});

// GET /api/admin/audit-logs
router.get('/audit-logs', async (req, res) => {
  const logs = await prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  res.json({ logs });
});

module.exports = router;
