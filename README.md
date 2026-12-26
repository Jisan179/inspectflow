# InspectFlow

**Visual staging QA, bug annotation and client sign-off for every release.**

A tester clicks **Report issue** on a staging site, circles the problem on a screenshot, and the developer receives a ticket with the page URL, browser, screen size, console errors and failed network requests already attached. The ticket links to a Git branch, resolves itself when the pull request merges on GitHub, goes back to the tester for a retest, and ends with the client approving one exact commit.

> **Release 2.0** moves the API from Prisma to TypeORM, adds a QA workspace (playbooks, test runs, routing rules, site checks, analytics, widget studio, notifications) and ships a redesigned dashboard. See [What is new in Release 2](#what-is-new-in-release-2) and [Upgrading from Release 1](#upgrading-from-release-1).

This is a university software engineering project (CSC4161). The course proposal is [docs/InspectFlow_CSC4161_Proposal.pdf](docs/InspectFlow_CSC4161_Proposal.pdf). Marker.io was studied for product and UX inspiration only. All code, branding and artwork are original.

| | |
| --- | --- |
| Dashboard | https://inspectflow-web-seven.vercel.app |
| Demo staging site (report bugs here) | https://inspectflow-staging.vercel.app |
| API and Swagger | https://inspectflow-api.onrender.com/api/docs |
| One-click demo | https://inspectflow-web-seven.vercel.app/login?demo=lead |

The free API sleeps after 15 idle minutes, and waking it can take more than a minute. The sign-in and registration pages show a *waking up* message, wait for the server and then continue on their own.

---

## Demo video

[![Watch the InspectFlow walkthrough on YouTube](https://i.ytimg.com/vi/uupQVRchj7U/maxresdefault.jpg)](https://youtu.be/uupQVRchj7U)

A 29-minute walkthrough of every role and main feature. Click the picture to watch it, or use this link:

| | |
|:---|:---|
| ▶️ **Watch online** | [youtu.be/uupQVRchj7U](https://youtu.be/uupQVRchj7U) |

Recorded on a local demo copy with fictional accounts. The GitHub merge is shown with a signed test webhook.

---

## Screenshots

| Landing | Project overview |
| --- | --- |
| ![Landing page with the interactive checkout-bug journey](docs/screenshots/landing.png) | ![Overview with the release gate and next step](docs/screenshots/overview.png) |

| Tickets | Ticket detail |
| --- | --- |
| ![Tickets list with compact filters and evidence preview](docs/screenshots/tickets.png) | ![Ticket detail with annotated screenshot, description and status stepper](docs/screenshots/ticket-detail.png) |

| Build review | Test runs |
| --- | --- |
| ![Build review with blockers and the client decision](docs/screenshots/build-review.png) | ![Test run with progress, result filters and a linked ticket](docs/screenshots/test-runs.png) |

---

## The workflow

1. **Report.** A tester opens the staging site, clicks *Report issue*, signs in, draws arrows and boxes, blurs anything private and sends. Console errors, failed requests and environment details are attached automatically.
2. **Triage.** The ticket lands in the project. A lead or developer assigns it, sets a priority and links a branch and pull request. Routing rules can do this automatically.
3. **Fix and retest.** When the linked pull request merges, a signed GitHub webhook moves the ticket to *Resolved*. The tester retests on the build and verifies the fix or reopens it.
4. **Sign off.** With no blocking tickets left, the client approves the build. The decision is recorded with the person, the time and the commit.

---

## Working with a client, step by step

A typical project has two people: a **developer** who builds a website and a **client** who tests it and asks for changes. Both need their own account.

### How accounts and roles work

- Registration asks only for a name, an email and a password. **An account has no role.**
- A role belongs to a **project**, not to a person. The same person can be a Project Lead in one project and a Tester / Client in another.
- There are three project roles: **Project Lead**, **Developer** and **Tester / Client**. Tester and Client are the same role, shown as one option in the interface. The four demo accounts are four people holding three roles.
- Whoever **creates a project becomes its Project Lead**. Everyone else is added to the project by that Lead, with a role chosen at that moment.

### The path

| # | Who | What happens |
| :-: | --- | --- |
| 1 | Developer | Registers and creates a project with the staging site URL and its allowed origin. The developer is the project's Project Lead and receives a widget key. |
| 2 | Developer | Deploys the website to a staging address of their choice and adds the one-line widget script (copy it from Project settings or Widget studio). |
| 3 | Client | Registers their own account. At this point the client cannot see the project yet. |
| 4 | Developer | Opens **Members, Add member**, enters the client's email and picks **Tester / Client**. |
| 5 | Client | Opens the staging site, clicks **Report issue**, signs in, circles the problem, blurs anything private and sends. A ticket reaches the developer with the screenshot, console errors, failed requests, page and browser. |
| 6 | Developer | Triages the ticket, fixes it and marks it resolved. A merged, linked pull request resolves it automatically. |
| 7 | Client | Retests on the staging site and presses **Verify fix**, or **Reopen** if it still fails. |
| 8 | Developer | Registers the build (branch, commit, preview URL) and marks it **ready for review**. |
| 9 | Client | Opens the build review. With no blocking tickets left, approves the build, or asks for changes with a note. The decision is stored with the person, the time and the commit. |

Steps 5 to 9 repeat for every build.

### What InspectFlow does not do

- It does **not host or upload the developer's website**. The developer deploys it anywhere and InspectFlow attaches to it through the widget script. Builds record the branch, commit and preview URL, not the code.
- There are **no email invitations**. The client registers first, then the Project Lead adds them by email.
- There are **no email notifications**. Assignments, comments, retests and build reviews appear in the dashboard.
- The role cannot be chosen at registration. It is chosen when a Lead adds someone to a project.

### Looking around without a project

A new account has no projects and shows an empty Projects page. To see a populated project, use **Explore the live demo** on the landing page, or the four role buttons on the sign-in page. The demo accounts are shared and public, so treat the demo project as disposable.

---

## What is new in Release 2

### Backend
- **TypeORM replaces Prisma.** The first migration *adopts* a database created by Release 1 and keeps every row, then adds what Release 2 needs. A fresh database is created from scratch.
- **Browser sessions** go through a same-origin request gateway with two HttpOnly, SameSite cookies. Direct API tools and the staging widget still use Bearer tokens.
- **QA workspace API** for playbooks, test runs, routing rules, site checks, analytics, widget settings and notifications. New tables: `QaPlaybook`, `QaRoutingRule`, `QaRun`, `QaCase`, `QaScan`, `QaFinding`, `QaWidget`, `QaNotificationRead`, plus `Ticket.priority`.

### Dashboard
- **Landing** with an interactive walk-through of one checkout bug (Report, Triage, Retest, Sign-off) and one-click demo sign-in as any of the four roles (`/login?demo=lead|dev|tester|client`).
- **Overview** built around a *release gate*: the current build, the path Blockers, Retest, Test run, Decision, and one next step for the signed-in role.
- **Projects, Builds and Build review** show readiness, blocking tickets, a checklist and a decision history. Confirmations use dialogs instead of browser pop-ups.
- **Tickets** with a compact filter bar, removable filter chips, search as you type, sorting, mobile cards, an evidence preview with enlarge, and a status stepper on the ticket page. Comment deletion asks first.
- **QA pages** with a clear first action when empty: starter playbook, starter routing rules, first site check. Test runs show progress, result filters and linked tickets.
- **Permission boundaries** are visible: read-only notices, role cards on the Members page, and a clear message when a role cannot open a page.
- **Design system.** Ink and lime palette on cool paper, Bricolage Grotesque for headlines, Inter for text and JetBrains Mono for IDs and commits. Motion is limited to actions (dialogs, toasts, filters, tab changes) and honours `prefers-reduced-motion`. Light and dark themes follow the operating system.
- **Accessibility.** Visible focus rings, skip links, labelled controls, keyboard-operable tabs, dialogs with focus handling, and text contrast of at least 4.5:1 on the pages that were sampled in both themes.

The 19 routes, features and role permissions from Release 1 are unchanged.

---

## Tech stack

| Part | Folder | Technology |
| --- | --- | --- |
| REST API | [apps/api](apps/api) | NestJS 11, TypeORM 0.3, PostgreSQL, Passport JWT, class-validator, Swagger, Throttler, Sharp, Zod |
| Dashboard | [apps/web](apps/web) | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4, SWR, Zod, lucide-react |
| Embeddable widget | [apps/widget](apps/widget) | TypeScript, html2canvas, Konva, esbuild, Jest |
| Demo staging site | [apps/staging](apps/staging) | Plain HTML and JavaScript with deliberate defects, widget embedded |
| Scripts | [scripts](scripts) | End-to-end demo workflow runner, local database helper |
| Documents | [docs](docs) | Architecture, compliance matrix, test report, guides |

Hosting used for the public demo: **Vercel** (dashboard and staging site), **Render** (API) and **Supabase** (PostgreSQL and private S3-compatible storage).

### Architecture

```text
 Staging site + widget ──Bearer──┐
                                 ▼
 Browser ──cookies──▶ Next.js gateway ──▶  NestJS API ──▶ PostgreSQL
 (dashboard)          /api/inspectflow         │      └──▶ S3-compatible storage
                                               ▲
                      GitHub ── signed webhook ┘
```

---

## Roles and permissions

| Capability | Project Lead | Developer | Tester / Client |
| --- | :---: | :---: | :---: |
| Report issues, comment | ✓ | ✓ | ✓ |
| Triage, assign, link branch and PR | ✓ | ✓ | |
| See console and network evidence | ✓ | ✓ | |
| Start work, mark a ticket resolved | ✓ | ✓ | |
| Verify or reopen a fix | ✓ | | ✓ |
| Register builds, mark ready for review | ✓ | ✓ | |
| Approve or request changes on a build | | | ✓ |
| Create and edit QA playbooks | ✓ | ✓ | |
| Start a test run from a playbook | ✓ | ✓ | ✓ |
| Site quality checks and QA analytics | ✓ | ✓ | |
| Routing rules (edit) | ✓ | read only | |
| Widget studio, project settings, GitHub | ✓ | | |
| Members and roles | ✓ | read only | read only |
| Delete tickets and projects | ✓ | | |

Every request is checked by the API as well as hidden in the interface.

---

## Getting started (local)

### Prerequisites
- Node.js 22 (see `.nvmrc`)
- pnpm 12 (`npm install -g pnpm@12.16.1`)
- PostgreSQL 15 or newer, either installed locally or from [docker-compose.yml](docker-compose.yml)

### Setup

```bash
# 1. Install everything (one command for all four apps)
pnpm install

# 2. Create the API configuration, then set DATABASE_URL and the JWT secrets
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local

# 3. Create the databases
createdb inspectflow
createdb inspectflow_test        # only needed for the API tests

# 4. Create tables and load demo data
pnpm --filter @inspectflow/api migration:run
pnpm --filter @inspectflow/api seed

# 5. Build the widget (also copies it into the web and staging apps)
pnpm build:widget
```

Run one command per terminal:

```bash
pnpm dev:api       # http://localhost:5001   Swagger: /api/docs   health: /health
pnpm dev:web       # http://localhost:3000   dashboard
pnpm dev:staging   # http://localhost:4000   demo shop with the widget
```

On Windows, [scripts/local-db.ps1](scripts/local-db.ps1) can start a project-local PostgreSQL instance (`.pgdata`, port 5433) so that an existing PostgreSQL service is never touched.

### Demo accounts

Created by the seed. They are fictional; never run the seed against a database that holds real data.

| Role | Email | Password |
| --- | --- | --- |
| Project Lead | `lead@inspectflow.demo` | `Demo@12345` |
| Developer | `dev@inspectflow.demo` | `Demo@12345` |
| Tester | `tester@inspectflow.demo` | `Demo@12345` |
| Client | `client@inspectflow.demo` | `Demo@12345` |

The login page lists the four roles as one-click buttons, and `/login?demo=<lead|dev|tester|client>` signs in directly. Set `NEXT_PUBLIC_SHOW_DEMO=false` to hide them on a public deployment.

### Signing in when the server is asleep

Before sending a sign-in or registration, the dashboard checks the API health endpoint through its own gateway (`/api/inspectflow/health`). If the server does not answer, it shows a *waking up* message, checks again every 5 seconds for up to about two and a half minutes, then signs you in. Opening the landing or sign-in page already starts waking the server.

Sign-in and registration are limited to `AUTH_RATE_LIMIT_PER_MIN` attempts per IP **and account** each minute, with a ceiling of ten times that per IP. The dashboard calls the API from its own server, so all dashboard users share one IP address; counting per account keeps one person's attempts from blocking everyone else.

---

## Configuration

### API (`apps/api/.env`)

All variables are validated with Zod at start-up ([app.config.ts](apps/api/src/config/app.config.ts)). A missing secret stops the server with a clear message. Template: [apps/api/.env.example](apps/api/.env.example).

| Variable | Purpose | Default |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL connection string | required |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET` | Signing keys, at least 16 characters | required |
| `JWT_ACCESS_TTL`, `REFRESH_TTL_DAYS` | Access token lifetime, refresh token days | `15m`, `7` |
| `PORT` | HTTP port | `5001` |
| `CORS_ORIGINS` | Dashboard origins allowed to call the API (comma separated) | `http://localhost:3000` |
| `PUBLIC_API_URL` | Public API URL, used in signed file links and webhook URLs | `http://localhost:5001` |
| `FRONTEND_URL` | Dashboard URL | `http://localhost:3000` |
| `QA_SCAN_ORIGIN` | Staging origin that Site Quality Checks may scan | `http://localhost:4000` |
| `STORAGE_DRIVER` | `local` (development) or `s3` | `local` |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE` | S3-compatible bucket | see template |
| `SIGNED_URL_TTL_SECONDS` | Lifetime of screenshot links | `300` |
| `WIDGET_MAX_PAYLOAD_KB`, `WIDGET_RATE_LIMIT_PER_MIN` | Widget request size and rate limit | `2048`, `20` |
| `AUTH_RATE_LIMIT_PER_MIN` | Sign-in and registration attempts per IP and account; the per-IP ceiling is ten times this | `10` |
| `SCREENSHOT_RETENTION_DAYS` | Delete screenshots of verified tickets after N days (0 keeps them) | `0` |

### Dashboard (`apps/web/.env.local`)

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | Public API URL (also the default gateway target) |
| `NEXT_PUBLIC_WEB_URL` | Public dashboard URL, used in the widget embed snippet |
| `INSPECTFLOW_API_URL` | Optional server-only API address for the gateway |
| `NEXT_PUBLIC_SHOW_DEMO` | Set to `false` to hide the demo sign-in buttons |

### Staging site

`WIDGET_KEY` and `API_URL` at build time ([apps/staging/.env.example](apps/staging/.env.example)).

---

## Everyday commands

| Task | Command |
| --- | --- |
| API end-to-end tests (needs the `inspectflow_test` database) | `pnpm test` |
| Widget unit tests | `pnpm --filter @inspectflow/widget test` |
| Type-check and lint everything | `pnpm lint` |
| Production build of every app | `pnpm build` |
| Apply database migrations | `pnpm --filter @inspectflow/api migration:run` |
| Reset the demo data | `pnpm --filter @inspectflow/api seed` |
| Run the scripted demo workflow | `node scripts/demo-flow.mjs` |
| Delete old screenshots (retention) | `pnpm --filter @inspectflow/api retention` |
| Start the compiled API | `pnpm --filter @inspectflow/api build && pnpm --filter @inspectflow/api start:prod` |

`pnpm build` rebuilds `apps/api/dist`. Stop a running `start:dev` before it, or the watcher loses its entry file.

### Embedding the widget

```html
<script src="https://YOUR-DASHBOARD/inspectflow-widget.js"
        data-key="if_pk_xxxxxxxx"
        data-api="https://YOUR-API"
        defer></script>
```

The project key is a public identifier. Security relies on the allowed-origin list, rate limits, payload limits and the tester sign-in. See [docs/CORE_MODULES.md](docs/CORE_MODULES.md).

---

## Project structure

```text
apps/
  api/        NestJS API: modules (auth, projects, tickets, builds, reports, qa, github, files, ...)
              providers/database: TypeORM entities and migrations
  web/        Next.js dashboard: app/ routes, components/ (ui, qa, journey demo), lib/
  widget/     Embeddable reporter: capture, annotation editor, collector, redaction
  staging/    Demo shop used to try the widget
docs/         Architecture, API reference, guides, test report, project report
scripts/      demo-flow.mjs, local-db.ps1
render.yaml   Render blueprint for the API
```

---

## Deployment

The step-by-step guide is [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

| Service | What | Notes |
| --- | --- | --- |
| Vercel | `apps/web` (root directory) and `apps/staging` | Set `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WEB_URL`. Staging needs `WIDGET_KEY` and `API_URL`. |
| Render | API from [render.yaml](render.yaml) | Build installs with pnpm, start runs migrations then `node dist/main`. |
| Supabase | PostgreSQL and private bucket | Use the session pooler connection string. |

Start command used by Render:

```bash
cd apps/api && pnpm migration:run && if [ "$RUN_SEED" = "true" ]; then pnpm seed; fi && node dist/main
```

Keep `RUN_SEED` set to `false`. The seed resets the demo project.

### Upgrading from Release 1

Release 1 used Prisma. Release 2 can run on the **same database** without new accounts or tokens:

1. Push Release 2 to the branch that Vercel and Render deploy. Their environment variables stay as they are.
2. Make sure the Render start command is the one above. The old command called `prisma migrate deploy`, which no longer exists.
3. On first start, the TypeORM migration checks that the existing tables are present, keeps all rows, adds `Ticket.priority` with the default `NORMAL`, and creates the QA tables. It is safe to run again.
4. The old `_prisma_migrations` table is left in place and is no longer used.

If the existing schema does not match, the migration stops with an error and Render keeps serving the previous API. Back up the database before the first Release 2 deploy.

---

## Security notes

- Passwords are hashed with bcrypt. Refresh tokens are stored hashed and revoked on sign-out.
- Screenshots live in private storage behind expiring signed links. Blurred areas are destroyed before upload.
- Tokens, cookies and passwords are stripped from captured console and network data.
- GitHub webhooks are verified with an HMAC signature and replay protection.
- Sign-in and registration attempts are limited per account and per IP. All rate limits are per instance and in memory.

---

## Documentation map

| Need | Read |
| --- | --- |
| How it fits together, ER diagram | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Each module in detail | [docs/CORE_MODULES.md](docs/CORE_MODULES.md) |
| Every endpoint | [docs/API_REFERENCE.md](docs/API_REFERENCE.md) and Swagger at `/api/docs` |
| Using the product | [docs/USER_GUIDE.md](docs/USER_GUIDE.md) |
| Showing the product | [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) |
| Course requirements | [docs/COMPLIANCE.md](docs/COMPLIANCE.md) |
| What was tested | [docs/TEST_REPORT.md](docs/TEST_REPORT.md) |
| Honest list of gaps | [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) |
| Hosting | [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |
| Comparison with Marker.io | [docs/MARKER_COMPARISON.md](docs/MARKER_COMPARISON.md) |

Parts of the documents in `docs/` were written for Release 1 (Prisma) and describe its test results. Where they differ from this README, this README is current.

---

## Known limitations

- A merge on a real GitHub repository has not been exercised end to end. Webhook handling is tested with signed requests.
- Email notifications are not implemented. Notifications appear in the dashboard.
- There are no automated browser tests. The dashboard flows were checked with scripted browser runs against a local production build (Chromium only).
- html2canvas redraws the page from the DOM, so some CSS, cross-origin images and iframes can differ in a screenshot.
- Free hosting sleeps when idle and Supabase pauses an inactive project after a week. Sign-in waits for a sleeping server, but the wait itself remains. Pinging the API `/health` URL every 10 minutes with an uptime monitor keeps the server awake.

More in [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md).

---

## Release history

| Version | Date | Summary |
| --- | --- | --- |
| **v2.0.2** | 26 Dec 2026 | Sign-in waits for a sleeping server; login limit counted per account |
| **v2.0.1** | 10 Dec 2026 | Fixes the first migration on a database created by Release 1 |
| **v2.0.0** | 10 Dec 2026 | TypeORM backend, QA workspace, session gateway, redesigned dashboard |
| v1.0.0 | 14 Nov 2026 | First public release: NestJS with Prisma, deployed on Vercel, Render and Supabase |
