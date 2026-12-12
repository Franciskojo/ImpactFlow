# ImpactFlow — Simple, Secure To-Do List Web App

A multi-user to-do list web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **MongoDB**. Designed for security, responsiveness, and easy deployment to **Vercel** or **Render** with **MongoDB Atlas**.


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
| Hosting | Vercel or Render (with MongoDB Atlas free M0 cluster) 



### Steps
1. Clone the repository and install dependencies:
   ```bash
   git clone <your-repo-url>
   cd ImpactAfrica
   npm install
   
   ```
2. Create `.env.local` from `.env.example` and set your `MONGODB_URI`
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