# ImpactFlow — Simple, Secure To-Do List Web App

A multi-user to-do list web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **MongoDB**. Designed for security, responsiveness, and easy deployment to **Vercel** or **Render** with **MongoDB Atlas**.

## Live Demo & Test Account

- **Live URL:** _Add your deployed HTTPS URL here after deploying_
- **Test Account (auto-seeded with sample lists and open/done/overdue items):**
  - **Email:** `demo@taskflow.app`
  - **Password:** `DemoPass123!`

---

## What Was Built

### Core Features
- **Authentication & Sessions**
  - Sign up with email and password, log in, and log out.
  - Persistent server-side sessions stored in MongoDB (with a TTL index on `expiresAt`) and delivered via `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookies.
  - Signed-out visitors are redirected to `/login` server-side and cannot access any list data or API endpoints.
  - Clear inline and server-side error messages for empty fields, invalid emails, short passwords, duplicate accounts, and wrong credentials.
- **Lists**
  - Create new lists, rename lists inline, and delete lists with an accessible confirmation dialog.
  - Each list displays its live count of open items (computed via MongoDB aggregation).
  - Strict per-user ownership checks on every query and mutation — one user can never read or modify another user's lists or items.
- **Items**
  - Add items, edit item text inline, mark items done/not done, and delete items.
  - Completed items are visually struck through, muted, and grouped below open items.
  - All lists and items are persisted on the server in MongoDB and sync across browsers and devices.

### Stretch Goals Included
- **Due dates with overdue highlighting** — Optional due date on any item, with overdue open items highlighted in red.
- **Filter tabs & Clear completed** — Filter any list by `All`, `Open`, or `Done`, plus a one-click `Clear completed` action.
- **Drag-and-drop reordering** — Reorder items via drag-and-drop (plus keyboard Up/Down buttons) with server-side persistence via MongoDB `bulkWrite`.
- **Dark mode & accessibility** — Light/dark theme toggle with system preference detection, semantic landmarks, ARIA labels, `aria-live` announcements, and full keyboard support.
- **Automated tests & CI** — Vitest integration test suite covering auth, CRUD, due dates, reordering, clear completed, and cross-user data isolation, run automatically via GitHub Actions (`.github/workflows/ci.yml`).

---

## Stack & Hosting

| Layer | Technology |
| --- | --- |
| Framework | Next.js 15 (App Router) + React 19 + TypeScript |
| Styling | Tailwind CSS v4 + `lucide-react` |
| Database | MongoDB (official `mongodb` Node.js driver; MongoDB Atlas in production) |
| Security | `crypto.scrypt` password hashing (random 16-byte salt + `timingSafeEqual`), SHA-256 hashed DB session tokens, security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`), auth rate limiting |
| Testing & CI | Vitest + GitHub Actions |
| Hosting | Vercel or Render (with MongoDB Atlas free M0 cluster) |

---

## Running Locally

### Prerequisites
- **Node.js 20+** (Node 22 recommended)
- A **MongoDB** database — either a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster or local MongoDB (`mongodb://127.0.0.1:27017/taskflow`)

### Steps
1. Clone the repository and install dependencies:
   ```bash
   git clone <your-repo-url>
   cd ImpactAfrica
   npm install
   ```
2. Create `.env.local` from `.env.example` and set your `MONGODB_URI`:
   ```bash
   cp .env.example .env.local
   ```
   ```env
   MONGODB_URI=mongodb+srv://<user>:<password>@cluster0.xxxxx.mongodb.net/taskflow?retryWrites=true&w=majority
   MONGODB_DB_NAME=taskflow
   SESSION_SECRET=replace-with-a-long-random-secret
   SEED_DEMO_ACCOUNT=true
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000). On first request, MongoDB indexes and the demo account (`demo@taskflow.app` / `DemoPass123!`) are created automatically.

### Running Tests & Production Build
```bash
npm run typecheck
npm test
npm run build
npm run start
```

---

## Deploying to Production (MongoDB Atlas + Vercel or Render)

### 1. Create a Free MongoDB Atlas Cluster
1. Sign in to [MongoDB Atlas](https://cloud.mongodb.com) and create a free **M0** cluster.
2. Under **Database Access**, create a database user with read/write permissions.
3. Under **Network Access**, allow access from anywhere (`0.0.0.0/0`) so your cloud host can connect.
4. Click **Connect → Drivers** and copy your `MONGODB_URI` connection string.

### 2A. Deploy on Vercel (Fastest for Next.js)
1. Push this repository to GitHub/GitLab.
2. Import the repository in [Vercel](https://vercel.com/new).
3. Add environment variables: `MONGODB_URI`, `MONGODB_DB_NAME=taskflow`, `SESSION_SECRET` (random 32+ char string), `SEED_DEMO_ACCOUNT=true`.
4. Click **Deploy** — Vercel provides an automatic public HTTPS URL.

### 2B. Deploy on Render (Blueprint)
1. Push this repository to GitHub/GitLab.
2. In the [Render Dashboard](https://dashboard.render.com), click **New + → Blueprint** and select your repository.
3. Paste your `MONGODB_URI` when prompted (`render.yaml` configures build, start, health check `/api/health`, and `SESSION_SECRET` automatically).
4. Click **Apply**.

---

## Known Issues & Notes

- **Free-tier cold starts:** On Render's free web service tier, the instance spins down after 15 minutes of inactivity; the first request after idle may take ~20–30 seconds. (Vercel serverless functions wake much faster.)
- **In-memory rate limiter:** Auth rate limiting uses an in-memory map per Node process, which resets on cold starts/restarts.
- **Drag-and-drop on touch screens:** HTML5 drag-and-drop works best on desktop; on mobile/touch devices, users can reorder items using the accessible Up/Down arrow buttons on each task row.
