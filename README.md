# ImpactFlow — Simple, Secure To-Do List Web App

A multi-user to-do list web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **MongoDB**. Designed for security, responsiveness, and deployment on **Vercel** with **MongoDB Atlas**.

---

## What Was Built

### Core Features
- **Authentication & Sessions**
  - Sign up with user name, email, and password; log in and log out (with SweetAlert2 confirmation).
  - Persistent server-side sessions stored in MongoDB (1-day expiration with a TTL index on `expiresAt`) and delivered via `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookies.
  - Signed-out visitors see the public landing page on `/` with zero list data and cannot reach any list data or API endpoints (`401` on all protected routes).
  - Clear inline and server-side error messages for empty fields, invalid emails, short passwords, duplicate accounts, and wrong credentials.
- **Lists**
  - Create new lists, rename lists inline, and delete lists with a SweetAlert2 confirmation step.
  - Each list displays its live count of open items (computed via MongoDB aggregation).
  - Strict per-user ownership checks on every query and mutation — one user can never read or modify another user's private lists or items.
- **Items**
  - Add items, edit item text inline, mark items done/not done, and delete items (with confirmation).
  - Completed items are visually struck through, muted, and grouped below open items.
  - All lists and items are persisted on the server in MongoDB and sync across browsers and devices.

### Stretch Goals & Extra Features Included
- **Due dates with overdue highlighting** — Optional due date on any item, with overdue open items highlighted in red.
- **Filter tabs & Clear completed** — Filter any list by `All`, `Open`, or `Done`, plus a `Clear completed` action.
- **Drag-and-drop reordering** — Reorder items via drag-and-drop (plus keyboard Up/Down buttons) with server-side persistence via MongoDB `bulkWrite`.
- **Share a list with another user** — Owners can share a list with another registered user by email and remove collaborators anytime; collaborators can manage items while rename/delete/sharing remain owner-only.
- **Password reset & automatic reminders by email** — Reusable SMTP email service (`nodemailer`) for welcome emails, password reset links (`/forgot-password` & `/reset-password`), and automatic incomplete-task reminders with cooldown tracking.
- **Dark mode & accessibility** — Light/dark theme toggle with system preference detection, semantic landmarks, ARIA labels, `aria-live` announcements, and full keyboard support.
- **Automated tests & CI** — 8 Vitest integration tests covering auth, CRUD, due dates, reordering, clear completed, cross-user isolation, email flows, and list sharing, run automatically via GitHub Actions (`.github/workflows/ci.yml`).

---

## Stack & Hosting

| Layer | Technology |
| --- | --- |
| Framework | Next.js 15 (App Router) + React 19 + TypeScript |
| Styling & UI | Tailwind CSS v4, `lucide-react`, SweetAlert2 |
| Database | MongoDB (official `mongodb` Node.js driver; MongoDB Atlas in production) |
| Email | Nodemailer (`EMAIL_PROVIDER=smtp`) |
| Security | `crypto.scrypt` password hashing (random 16-byte salt + `timingSafeEqual`), SHA-256 hashed DB session & reset tokens, security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`), auth rate limiting |
| Testing & CI | Vitest + GitHub Actions (`mongo:7` service container) |
| Hosting | Vercel (with MongoDB Atlas) |

---

## How to Run Locally

### Prerequisites
- **Node.js 20+** (Node 22 recommended)
- A **MongoDB** database (MongoDB Atlas or local MongoDB)

### Steps
1. Clone the repository and install dependencies:
   ```bash
   git clone <your-repo-url>
   cd ImpactAfrica
   npm install
   ```
2. Create `.env.local` from `.env.example` and fill in `MONGODB_URI`, `MONGODB_DB_NAME`, `SESSION_SECRET`, and (optionally) `SMTP_*` variables for email delivery.
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000).

### Running Tests & Production Build
```bash
npm run typecheck
npm test
npm run build
npm run start
```

---

## Known Issues

- **Serverless background timers on Vercel:** The built-in Node.js reminder interval (`src/instrumentation.ts`) runs continuously on long-running Node servers; on serverless platforms like Vercel, use an external cron trigger calling `GET` or `POST /api/reminders/send` with `Authorization: Bearer <CRON_SECRET>` (configured in `.github/workflows/reminder-cron.yml`).
- **In-memory auth rate limiter:** Rate limiting on `/api/auth/*` uses an in-memory map per server instance, so limits reset across cold starts or separate serverless invocations.
- **Drag-and-drop on touch screens:** HTML5 drag-and-drop works best on desktop browsers; on mobile/touch devices, use the Up/Down arrow buttons on each task row to reorder items.
- **Windows DNS SRV lookups:** Some local Windows/ISP DNS resolvers refuse `mongodb+srv://` SRV queries; if that happens locally, use MongoDB Atlas's standard `mongodb://` replica-set connection string in `.env.local`.


---

## Known Issues

- **Serverless background timers on Vercel:** The built-in Node.js reminder interval (`src/instrumentation.ts`) runs continuously on long-running Node servers; on serverless platforms like Vercel, use an external cron trigger calling `GET` or `POST /api/reminders/send` with `Authorization: Bearer <CRON_SECRET>` (configured in `.github/workflows/reminder-cron.yml`).
- **In-memory auth rate limiter:** Rate limiting on `/api/auth/*` uses an in-memory map per server instance, so limits reset across cold starts or separate serverless invocations.
- **Drag-and-drop on touch screens:** HTML5 drag-and-drop works best on desktop browsers; on mobile/touch devices, use the Up/Down arrow buttons on each task row to reorder items.
- **Windows DNS SRV lookups:** Some local Windows/ISP DNS resolvers refuse `mongodb+srv://` SRV queries; if that happens locally, use MongoDB Atlas's standard `mongodb://` replica-set connection string in `.env.local`.