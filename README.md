# Pulse Institute — class & tuition institute system demo

A demo website and management system for a multi-teacher class institute in Anuradhapura: public site with the weekly timetable, online admissions, monthly fees, attendance, lessons and results.
Built by D. Kezara (Oreveon Technologies). Pulse Institute is not a real business; names, numbers and address are samples.

## What's inside
- **Public website** — this week's timetable by batch, classes and monthly fees, teachers, how it works, map.
- **Apply online** (`/apply.html`) — student and guardian details and classes; the application lands in the dashboard for the office to approve.
- **Institute system** (`/app/`) — sign in as a role, no password:
  - **Owner / office** — today's classes and payments, monthly fees with one-tap receipts and WhatsApp reminders, students, admissions, classes, QR attendance, exams and results, colourful reports (income, collection by class, unpaid fees by age, teacher payouts), message outbox, settings.
  - **Teacher** — own classes, registers, posting lessons and recordings, marks, earnings share.
  - **Student and parent portal** — fees by month, lessons that unlock when the month is paid, results, class card with QR, pay online.
  - **Pay-by-link and receipt pages** — what a parent opens from a WhatsApp message.
- **Live link** — an application, payment or register shows up in every open tab instantly (same browser).

Front end only: data is kept in the visitor's browser (localStorage) and resets daily. The fee rules live in a small tested engine (`packages/engine-membership`), and `supabase/` holds a ready database for a real institute: schema, row-level security per role, and scheduled jobs.

## Run
```bash
npm install
npm run dev      # http://localhost:4317
npm run build    # output in dist/
npm test         # engine, store and database tests
```

## Stack
Vite · React · TypeScript · Vitest · Supabase (Postgres) · Playwright (e2e)
