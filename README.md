# AI Scheduler

Personal productivity app — daily schedule emails powered by Gemini, task management, and reply-to-reschedule via IMAP.

## Stack

Next.js 14 · TypeScript · Tailwind · Prisma (SQLite) · Gemini · Nodemailer (SMTP) · ImapFlow · node-cron

## Features

- **Admin** — add users by email (no password); welcome email sent automatically
- **Users** — sign in with email only (admin-added users); admins use email + password
- **Schedule** — pick task + date/time, send AI-generated daily digest email
- **Tasks** — CRUD with priority, estimated minutes, due dates
- **Reply loop** — user replies to schedule email → IMAP poll → Gemini parses intent → updated schedule emailed back
- **Settings** — wake/sleep time, role, interests, tone preference

## Setup

```bash
cd ai-scheduler
npm install
cp .env.example .env   # or create .env manually
npx prisma db push
npm run seed:admin
```

### `.env`

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | SQLite path, e.g. `file:./dev.db` |
| `GEMINI_API_KEY` | Google Gemini API key |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | Outgoing email (Gmail app password) |
| `IMAP_HOST` / `IMAP_PORT` / `IMAP_USER` / `IMAP_PASS` | Incoming email for reply polling |
| `NEXT_PUBLIC_APP_URL` | App URL, e.g. `http://localhost:3000` |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Admin login credentials |
| `USER_ID` | Legacy scripts only (optional) |

Gmail: use an [App Password](https://support.google.com/accounts/answer/185833) for `SMTP_PASS` and `IMAP_PASS` (quote values with spaces).

## Run

```bash
# Terminal 1 — web app
npm run dev:clean

# Terminal 2 — digest cron (5:30 AM) + reply polling (every 5 min)
npm run scheduler
```

Open [http://localhost:3000](http://localhost:3000)

| Route | Access |
|-------|--------|
| `/login` | Email-first login |
| `/schedule` | Send & track schedule emails |
| `/tasks` | Manage tasks |
| `/settings` | User preferences |
| `/admin` | Admin only — add users |

**Default admin** (after `seed:admin`): `admin@localhost` / `admin123`

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | Dev server on port 3000 |
| `npm run dev:clean` | Kill port 3000, clear `.next`, start dev |
| `npm run scheduler` | Cron digest + IMAP reply polling |
| `npm run seed:admin` | Create/update admin from `.env` |
| `npx tsx scripts/send-digest-now.ts` | Send digest manually |
| `npx tsx scripts/poll-once.ts` | Run IMAP reply poll once |
| `npx tsx scripts/process-reply-now.ts` | Process a specific pending reply |

## Flow

1. Admin adds user email → welcome email sent
2. User logs in with email → `/schedule`
3. User enters **task** + **date/time** → schedule email sent via Gemini
4. User replies to email (e.g. change wake time) → scheduler picks up reply → updated plan emailed back

## Project layout

```
app/           Pages & API routes
lib/           auth, db, gemini, email, imap
prisma/        schema + SQLite db
scripts/       scheduler, seed, manual tools
components/    Nav, TaskCard
```
