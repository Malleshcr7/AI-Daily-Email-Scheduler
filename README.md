# AI Scheduler

AI Scheduler is a personal productivity app that turns tasks and user preferences into AI-generated schedule emails. It includes email-first login, admin-managed users, task management, scheduled digests, and an IMAP reply loop for updating plans from email.

## Tech Stack

- Next.js 14 App Router
- React 18 and TypeScript
- Tailwind CSS
- Prisma with SQLite
- Google Gemini via `@google/genai`
- Nodemailer for SMTP email
- ImapFlow for inbound email polling
- node-cron for background scheduling

## Features

- Admin dashboard for adding users by email
- Email-only login for admin-created users
- Admin password login seeded from environment variables
- Task CRUD with priority, estimates, due dates, and status
- Schedule generation from a task, date, time, and profile preferences
- AI-generated schedule and digest emails
- Reply-to-reschedule flow through IMAP polling
- `arise` email keyword trigger for sending a registered user their schedule
- User settings for wake time, sleep time, role, interests, skills, and tone

## Getting Started

### Prerequisites

- Node.js 18+
- npm
- A Gemini API key
- SMTP and IMAP credentials for the mailbox used by the app

### Install

```bash
npm install
```

Create a local `.env` file in the project root. A minimal development setup looks like this:

```bash
DATABASE_URL="file:./dev.db"
NEXT_PUBLIC_APP_URL="http://localhost:3000"

GEMINI_API_KEY="your-gemini-api-key"
GEMINI_MODEL="gemini-3.1-flash-lite"
GEMINI_RESEARCH_MODEL="gemini-2.5-flash"

SMTP_HOST="smtp.gmail.com"
SMTP_PORT="587"
SMTP_USER="your-mailbox@gmail.com"
SMTP_PASS="your-app-password"
EMAIL_FROM="your-mailbox@gmail.com"
EMAIL_FROM_NAME="AI Scheduler"

IMAP_HOST="imap.gmail.com"
IMAP_PORT="993"
IMAP_USER="your-mailbox@gmail.com"
IMAP_PASS="your-app-password"
IMAP_POLL_MINUTES="2"
ARISE_KEYWORD="arise"

ADMIN_EMAIL="admin@localhost"
ADMIN_PASSWORD="admin123"
SESSION_SECRET="replace-this-in-production"
```

For Gmail, use an app password for `SMTP_PASS` and `IMAP_PASS`. Quote app passwords if they contain spaces.

### Database

```bash
npx prisma db push
npm run seed:admin
```

The default seeded admin is `admin@localhost` / `admin123` unless `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set.

### Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

`npm run dev` starts both the Next.js dev server and the IMAP watcher. To run only the web app:

```bash
npm run dev:next
```

To run the scheduled background jobs separately:

```bash
npm run scheduler
```

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js on port 3000 and the IMAP watcher |
| `npm run dev:next` | Start only the Next.js dev server |
| `npm run dev:clean` | Kill port 3000, remove `.next`, and start dev mode |
| `npm run build` | Build the production app |
| `npm run start` | Start the production server |
| `npm run lint` | Run Next.js linting |
| `npm run scheduler` | Run daily digest cron and inbox polling |
| `npm run seed:admin` | Create or update the admin user |
| `npm run test:groundsearch` | Test Gemini grounding/search behavior |
| `npm run test:gemini-lite` | Test the configured Gemini lite model |

## App Routes

| Route | Purpose |
| --- | --- |
| `/login` | Email-first login |
| `/schedule` | Generate and send schedules |
| `/tasks` | Manage user tasks |
| `/settings` | Edit user preferences |
| `/admin` | Admin-only user management |

## Email Flow

1. Admin adds a user email.
2. The user receives a welcome email and can log in with that email.
3. The user creates tasks and sends a generated schedule email.
4. The user can reply to a schedule email with changes.
5. The scheduler polls IMAP, parses the reply with Gemini, updates the schedule, and emails the result back.
6. A registered user can email the app mailbox with the `ARISE_KEYWORD` to receive their schedule.

## Project Structure

```text
app/          Next.js pages, layouts, and API routes
components/   Shared React components
lib/          Auth, database, Gemini, email, IMAP, and digest helpers
prisma/       Prisma schema and local SQLite database
scripts/      Development, scheduler, seed, debug, and manual run scripts
```

## Notes

- Local SQLite database files are ignored by Git.
- Runtime state files for inbound processing and Gemini quota tracking are ignored by Git.
- Do not commit `.env` files or email/API credentials.
