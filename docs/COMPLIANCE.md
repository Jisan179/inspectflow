# Compliance and traceability

Status words used: **Verified** = covered by an automated test or a recorded manual run (see [TEST_REPORT.md](TEST_REPORT.md)). **Implemented** = built and type-checked but not independently verified. **Not done** = absent. **External** = needs your accounts or authorisation.

## 1. CSC4161 final software checklist

| Item | Local Section B build |
| --- | --- |
| Backend stack | NestJS and PostgreSQL through TypeORM. Migrations create a fresh schema or adopt the matching schema from the GitHub version. |
| CRUD and transactions | Projects, memberships, tickets and builds each support create, list, read, update and delete. List endpoints expose pagination. Tests verify that a forced transaction failure rolls back ticket creation and build approval. |
| API behavior | JWT and project-role guards, bcrypt, create/update DTOs, global validation, consistent errors, CORS and Swagger. |
| Frontend | 12 App Router pages with the original InspectFlow design. React forms use client state and validation. Project data comes from NestJS. |
| Browser authentication | Section B style server-side cookie handling. The Next.js gateway sets HttpOnly cookies, rotates and revokes the refresh token, and applies route protection. |
| Evidence | 163 API tests, 21 widget tests, production builds, and Chrome checks for all 12 pages and the session workflow. |
| Proposal | Five-page CSC4161 proposal in this checkout. Confirm the group and faculty details, responsibilities and Figma links before submission. |
| Figma and final report | Scheduled as the next phase. |
| Git contribution and live demo | Preserve each member's genuine contribution and verify the final deployment from this version. The existing hosted build predates this local update. |

The Final/Sec-B exercises illustrate App Router navigation, reusable React components, controlled form state, Zod and HttpOnly cookies. The examples were used as implementation references for InspectFlow's existing domain.

## 2. Proposal traceability

### Objectives (section 7)

| # | Objective | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Widget captures viewport, user agent, console errors, failed fetch/XHR and submits with a screenshot | Verified | `apps/widget/test/collector.test.ts`; real-browser run produced ticket IF-4 with every field and no manual entry |
| 2 | Annotation editor with arrows, boxes, blur; stored image has no original pixels | Verified | `redact.test.ts`; stored PNG blur region had 91 distinct colours over 49,288 pixels |
| 3 | Ticket lifecycle with role permissions; roles cannot read other projects | Verified | `ticket-workflow.spec.ts`, `tickets.e2e-spec.ts`, `projects-authz.e2e-spec.ts` |
| 4 | Merged PR resolves the ticket; invalid signature gets 401 | Verified with signed test requests. **External** for a real GitHub merge | `github.e2e-spec.ts`, `github-signature.spec.ts`, `scripts/demo-flow.mjs` |
| 5 | Client sees and approves only shared builds; tokens/cookies removed from logs; invalid files rejected | Verified | `builds.e2e-spec.ts`, `sanitize.spec.ts`, `reports.e2e-spec.ts`, `image.service.spec.ts` |

### Scope and screens (sections 8 and 10)

| Item | Status | Where |
| --- | --- | --- |
| Authentication, per-project roles | Verified | `modules/auth`, `modules/access`; `/login`, `/register` |
| Project, member and build management | Verified | `modules/projects`, `modules/builds`; project Settings, Members, Builds pages |
| 10.1 Sign in and project list | Verified | `/app/projects` |
| 10.1 Staging site with widget (button, screenshot, description, severity) | Verified (manual) | `apps/staging`, `apps/widget` |
| 10.1 Annotation editor: arrows, boxes, blur, undo, redo | Verified (manual + unit) | `apps/widget/src/editor.ts` |
| 10.1 My reports: status, replies, comment, verify or reopen | Verified | project "My reports" tab, ticket page |
| 10.1 Build review page: summary, open tickets, approve or request changes with note | Verified | `/app/builds/:id` |
| 10.1 Notifications: email on status change (Optional) | **Not done** | would need an SMTP service; listed as future work |
| 10.2 Ticket dashboard: filter by project, build, status, severity, assignee; sort, search | Verified | ticket list (project is the page scope) |
| 10.2 Ticket detail: annotated screenshot, environment, console errors, failed-request viewer, status, comment | Verified | `/app/tickets/:id` |
| 10.2 Branch / PR linking, automatic status change after merge | Verified (signed requests) | ticket Triage card, `modules/github` |
| 10.2 Build management: register and mark ready | Verified | Builds tab |
| 10.2 Duplicate marking (Optional) | Verified (API); no dashboard button | `POST /tickets/:id/duplicate` |
| 10.3 Project settings: create, rotate key, allowed domains | Verified | Settings tab |
| 10.3 Member management | Verified | Members tab |
| 10.3 GitHub connection: repository, secret, delivery history | Verified | Settings tab |
| 10.3 Overview report (Optional): counts, approval history, activity | Verified | Overview tab |
| 10.4 Widget button and panel, authenticates with project key | Verified | `apps/widget/src/ui.ts` |
| 10.4 Background collector with rolling buffer and secret removal | Verified | `collector.ts`, `ring-buffer.ts` |
| File upload validation, signed URLs, log sanitisation | Verified | `image.service.ts`, `storage.service.ts`, `sanitize.ts` |

### Modules (section 12)

| Module | Status | Notes |
| --- | --- | --- |
| Auth & Users (Passport, bcrypt) | Verified | |
| Projects & Memberships (guards, keys) | Verified | |
| Builds & Approvals | Verified | |
| Tickets & Comments (class-validator) | Verified | |
| Reports ingest (key, origin, rate limit, sanitise) | Verified | Throttler |
| Files (validation, storage, signed URLs, Sharp) | Verified for the local driver. **Implemented** for the S3 driver | Multer is used inside NestJS's `FileInterceptor` |
| GitHub integration (HMAC, map PR and branch to tickets) | Verified. The proposal also mentions the "GitHub API"; **no outbound GitHub API calls are made** (the webhook carries everything needed) | |
| Frontend app | Verified | |
| Capture widget | Verified | |

### Entities (section 13)

All 11 entities exist with the proposal's fields and relationships ([ARCHITECTURE.md](ARCHITECTURE.md)). Differences: `Build.name` and `Ticket.number`, `Ticket.duplicateOfId`, `Ticket.updatedAt`, `WebhookDelivery.outcome`, `BuildApproval.commitSha`, `Artifact.createdAt` were added for the features above; `RefreshToken` and `ActivityLog` are extra tables (refresh-token revocation, activity history and audit log). `BuildApproval.decision` uses `APPROVED` / `CHANGES_REQUESTED`.

### Security and privacy (section 14)

| Statement | Status | Evidence |
| --- | --- | --- |
| bcrypt passwords, short-lived JWT access plus refresh tokens | Verified | `auth.e2e-spec.ts` (hash format, rotation, logout) |
| Guard checks membership for every project request; queries filtered by project | Verified | `projects-authz.e2e-spec.ts` |
| Widget key stored hashed, allowed origins, rate limit, size limit, rotation | Verified | `reports.e2e-spec.ts`, `rate-limit.e2e-spec.ts` |
| class-validator DTOs, parameterised queries | Verified | validation tests; Prisma |
| Log sanitisation, plain-text storage, escaped rendering | Verified | `sanitize.spec.ts`; React renders text, never HTML |
| Uploads: size, MIME, magic bytes, random keys, private bucket, expiring URLs, blur applied before upload | Verified (local driver) | `image.service.spec.ts`, `reports.e2e-spec.ts` |
| Webhook HMAC and delivery-id replay protection | Verified | `github.e2e-spec.ts` |
| Tell the tester what is captured | Verified | widget panel lists it before sending |
| Delete data with the project | Verified | project deletion tests (rows and files) |
| HTTPS, restricted CORS, env secrets, audit logging of approvals and role changes | CORS, env secrets, audit log **Verified**. HTTPS **External** (provided by Vercel and Render once deployed) | |

## 3. Verification references

- [REST endpoints and errors](API_REFERENCE.md)
- [Current architecture](ARCHITECTURE.md)
- [Test report and earlier demo evidence](TEST_REPORT.md)
- [CSC4161 proposal](InspectFlow_CSC4161_Proposal.pdf)
