# Kashi Core PR — Backend

Express + Prisma (PostgreSQL) + JWT + Nodemailer + PDFKit backend for the Kashi Core PR
internal platform (EMS / HR / Attendance / CRM / Reporting).

This pairs with the frontend prototype. The frontend currently mocks auth and data —
point it at this API's endpoints (listed below) to make it real.

## 1. What's included

- **Auth**: OTP-based login. Employee submits name/email/department → a 6-digit code is
  generated, hashed, stored, and emailed to `kashicorepr@gmail.com` (never to the employee).
  Admin relays it manually. Correct code → JWT issued, attendance auto-marked.
- **Attendance**: login/logout tracking, working hours, history.
- **Sales CRM**: full lead-capture schema (all fields from the spec), daily stats, leaderboard.
- **Editing / Social Media / Co-Founder journal logs**: department-specific daily entries.
- **Reports**: on-demand branded PDF generation (`PDFKit`) auto-emailed to the company inbox.
- **Admin**: employee management, leave approvals, live attendance, audit log.
- **Security**: JWT auth, bcrypt-hashed OTPs, helmet, rate limiting, XSS sanitization, CORS,
  zod input validation, audit logging.

## 2. Local setup

```bash
cd backend
npm install
cp .env.example .env   # fill in DATABASE_URL, JWT_SECRET, SMTP_*, etc.
npx prisma migrate dev --name init
npm run seed            # creates an initial Founder/Admin user
npm run dev
```

API runs at `http://localhost:4000`. Health check: `GET /health`.

## 3. Gmail SMTP setup (for kashicorepr@gmail.com)

Gmail blocks plain passwords for SMTP. You need an **App Password**:

1. Enable 2-Step Verification on the kashicorepr@gmail.com account.
2. Go to https://myaccount.google.com/apppasswords
3. Generate an app password for "Mail" → copy the 16-character code.
4. Put it in `.env` as `SMTP_PASS` (not the normal Gmail password).

If you'd rather not use Gmail directly, swap in any SMTP provider (SendGrid, Postmark,
Resend) — only `src/services/email.js` needs to change.

## 4. Database (Railway / Render Postgres)

1. Create a Postgres instance on Railway or Render.
2. Copy its connection string into `DATABASE_URL` in `.env`.
3. Run `npx prisma migrate deploy` against it (or `migrate dev` locally, `deploy` in CI/CD).

## 5. Deploying the API (Railway or Render)

**Railway**
1. `railway init` in this folder, or connect the GitHub repo in the dashboard.
2. Add all `.env` variables under Railway's "Variables" tab.
3. Set the start command to `npm start`.
4. Add a `postdeploy`/release step: `npx prisma migrate deploy`.

**Render**
1. New → Web Service → connect repo, root directory `backend/`.
2. Build command: `npm install && npx prisma generate`
3. Start command: `npm start`
4. Add env vars in the dashboard; add a Render Postgres instance and set `DATABASE_URL`.
5. Add a "Pre-Deploy Command": `npx prisma migrate deploy`.

Point `CLIENT_URL` at your deployed frontend's origin (for CORS), and point the frontend's
API base URL at this service's public Railway/Render URL.

## 6. Key API endpoints

```
POST   /api/auth/request-otp        { fullName, email, department }
POST   /api/auth/verify-otp         { email, code }
POST   /api/auth/logout

GET    /api/attendance/me?month=YYYY-MM
POST   /api/attendance/logout

POST   /api/sales/leads
GET    /api/sales/leads?date=YYYY-MM-DD
GET    /api/sales/stats/today
GET    /api/sales/leaderboard

POST   /api/logs/editing            POST /api/logs/social          POST /api/logs/journal
GET    /api/logs/editing/today      GET  /api/logs/social/today    GET  /api/logs/journal/history

POST   /api/reports/generate        { type: "Daily" | "Weekly" | "Monthly" }
GET    /api/reports/history

GET    /api/admin/employees
PATCH  /api/admin/employees/:id
DELETE /api/admin/employees/:id     (soft-deactivates)
GET    /api/admin/attendance/live
GET    /api/admin/leave-requests
PATCH  /api/admin/leave-requests/:id
GET    /api/admin/audit-logs

GET    /api/notifications
PATCH  /api/notifications/:id/read
POST   /api/notifications/leave-request
```

All routes except `/api/auth/*` and `/health` require `Authorization: Bearer <token>`
(the token is also set as an httpOnly cookie on login, so browser clients work without
manually attaching it).

## 7. Extending to remaining departments

Graphic Designer, Website Developer, Photographer, Intern, and Accounts don't yet have
dedicated Prisma models — they follow the exact same pattern as `EditingLog` /
`SocialLog` in `prisma/schema.prisma` and `src/routes/logs.js`. Duplicate a model, add a
route block, and wire it into the frontend's generic department form.

## 8. What's intentionally NOT done here

- File/media storage (Cloudinary/S3) — add when you're ready to accept uploads (thumbnails,
  final videos, design assets).
- Automated weekly/monthly report *scheduling* — `/api/reports/generate` is currently
  on-demand; wire it to a cron job (e.g. `node-cron` or a Railway/Render scheduled job)
  for automatic weekly/monthly runs.
- WhatsApp notifications, Google Calendar/Drive integration, mobile app — listed as future
  features in the spec; this backend's schema and route structure was built to extend into
  those without rework.
