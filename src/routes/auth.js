const express = require('express');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const rateLimit = require('express-rate-limit');

const prisma = require('../config/db');
const { sendOtpToAdmin } = require('../services/email');
const { generateCode, hashCode, compareCode, expiryDate } = require('../services/otp');

const router = express.Router();

const DEPARTMENTS = [
  'FOUNDER','CO_FOUNDER','SALES','EDITING','SOCIAL_MEDIA_MANAGER','GRAPHIC_DESIGNER',
  'HR','ACCOUNTS','WEBSITE_DEVELOPER','VIDEO_EDITOR','PHOTOGRAPHER','INTERN','OTHER'
];

// Tight rate limit on OTP requests to prevent abuse / email flooding
const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: 'Too many verification requests. Try again later.' },
});

const requestOtpSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  department: z.enum(DEPARTMENTS),
});

// POST /api/auth/request-otp
router.post('/request-otp', otpLimiter, async (req, res) => {
  const parsed = requestOtpSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });

  const { fullName, email, department } = parsed.data;

  // Find or create the employee record (unverified employees can still request access)
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({ data: { fullName, email, department } });
  }

  const code = generateCode();
  const codeHash = await hashCode(code);

  await prisma.otpRequest.create({
    data: {
      userId: user.id,
      fullName,
      email,
      department,
      codeHash,
      expiresAt: expiryDate(),
      requestIp: req.ip,
    },
  });

  try {
    await sendOtpToAdmin({ fullName, email, department, code, requestedAt: new Date() });
  } catch (err) {
    console.error('OTP email failed to send:', err.message);
    return res.status(502).json({ error: 'Could not send verification request. Contact the admin directly.' });
  }

  res.json({ message: 'Verification code generated and sent to the admin. Ask them for the code.' });
});

const verifyOtpSchema = z.object({
  email: z.string().email(),
  code: z.string().length(6),
});

// POST /api/auth/verify-otp
router.post('/verify-otp', async (req, res) => {
  const parsed = verifyOtpSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

  const { email, code } = parsed.data;

  const otp = await prisma.otpRequest.findFirst({
    where: { email, consumed: false, expiresAt: { gt: new Date() } },
    orderBy: { requestedAt: 'desc' },
  });

  if (!otp) return res.status(400).json({ error: 'No active verification request. Generate a new code.' });

  const valid = await compareCode(code, otp.codeHash);
  if (!valid) return res.status(401).json({ error: 'Incorrect code' });

  await prisma.otpRequest.update({ where: { id: otp.id }, data: { consumed: true } });

  const user = await prisma.user.update({
    where: { id: otp.userId },
    data: { active: true },
  });

  // Mark today's attendance automatically
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const now = new Date();
  await prisma.attendance.upsert({
    where: { userId_date: { userId: user.id, date: today } },
    update: { loginTime: now, status: 'PRESENT' },
    create: { userId: user.id, date: today, loginTime: now, status: 'PRESENT' },
  });

  const token = jwt.sign(
    { id: user.id, email: user.email, department: user.department, role: user.role, fullName: user.fullName },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '12h' }
  );

  res.cookie('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 12 * 60 * 60 * 1000,
  });

  res.json({
    token, // also returned in body for mobile / non-cookie clients
    user: { id: user.id, fullName: user.fullName, email: user.email, department: user.department, role: user.role },
  });
});

// POST /api/auth/logout
router.post('/logout', async (req, res) => {
  res.clearCookie('token');
  res.json({ message: 'Logged out' });
});

module.exports = router;
