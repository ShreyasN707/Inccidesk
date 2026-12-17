# IncidentDesk

A lightweight incident and runbook manager for small engineering teams, built with the MERN stack.

Monitoring tools push alerts to a webhook. IncidentDesk collapses duplicate alerts into one incident, tracks who owns it and where it stands, and shows the matching **runbook** so any on-call engineer knows what to do, instead of the fix living in one person's head.

## Problem it solves

Alerts are noisy (the same problem fires dozens of times), ownership is unclear, and fixes are tribal knowledge. IncidentDesk gives the team one place to see what is broken, who owns it, and how to fix it.

## Features

- **Alert webhook** (`POST /api/v1/alerts`, API-key protected) with **atomic deduplication**: identical alerts become one incident with an alert counter, even when they arrive simultaneously.
- **Incident lifecycle**: `open → acknowledged → resolved` (admin can reopen), enforced server-side. Every action is written to a timeline.
- **Ownership**: assign to anyone (admin) or "Take it" (engineer). Unassigned incidents are highlighted.
- **Severity escalation**: a duplicate with higher severity escalates the incident automatically.
- **Runbooks** in markdown, matched to incidents by exact alert title first, then by service default.
- **Dashboard**: open incidents by severity, unassigned count, mean time to resolve, 24h alert volume, active incidents, noisiest services.
- **Roles**: admin and engineer. Search, filters and pagination on incidents.
- **Alert simulator page**: send one alert or a burst of N identical ones and watch them collapse.

## Tech stack

MongoDB, Express, React (Vite), Node.js. Also Mongoose, Zod (validation), JWT + bcrypt, helmet, rate limiting, pino logging, TanStack Query, Jest + Supertest. Docker and GitHub Actions for ops.

## Architecture

```
Monitoring tools / simulator ──POST /api/v1/alerts (x-api-key)──┐
React SPA (Vite) ──Bearer JWT──> /api/v1/*                      ▼
                         ┌──────────────── Express API ───────────────┐
                         │ helmet · cors · rate limit · body limit    │
                         │ routes → validate (Zod) → auth/role        │
                         │        → services (all business rules)     │
                         │        → Mongoose models                   │
                         │ central error handler (one JSON shape)     │
                         └───────────────────┬────────────────────────┘
                                             ▼
                      MongoDB: users · services · incidents · alerts (TTL) · runbooks · apikeys
```

Key decisions:

- **Dedupe is enforced by the database.** `findOneAndUpdate` with `upsert` plus a *partial unique index* on `fingerprint` where `isActive: true`. Two simultaneous alerts can't both insert; the loser gets a duplicate-key error, retries, and matches the existing incident. No check-then-insert race.
- **Single-document atomicity instead of transactions.** Each state change is one conditional update (`{_id, status: {$in: allowedFrom}}`) that also appends the timeline entry. Concurrent clicks get `409`, never corrupt data.
- **Bounded growth.** Duplicates never add timeline entries, the timeline is capped at 500, and raw alerts expire after 30 days (TTL index).
- **Alerts are never dropped.** Unknown services are auto-registered as `unmapped`.
- **A resolved incident is not silently reopened.** A new alert opens a new incident linked through `previousIncidentId`, so recurring problems are visible and resolution times stay honest.
- **Security:** hashed API keys, `tokenVersion` for instant token revocation, role never accepted at registration, credentials redacted from logs.

Business logic lives in `server/src/services/`; route files stay thin.

```
server/src/  config/ models/ middleware/ services/ routes/ scripts/seed.js  app.js  server.js
server/tests/  ingestion · incidents (state machine, roles, runbooks, dashboard) · auth
client/src/  pages/ components.jsx api.js auth.jsx
```

## Setup

Requires Node 20+ and MongoDB (local, Atlas, or Docker).

```bash
# 1. API
cd server
cp .env.example .env          # set JWT_SECRET
npm install
npm run seed                  # demo users, runbooks, incidents; prints a demo API key once
npm run dev                   # http://localhost:5000

# 2. Web app (new terminal)
cd client
npm install
npm run dev                   # http://localhost:5173
```

Demo logins after seeding: `admin@example.com` (admin) and `asha@example.com` (engineer), password `Password@123`.

**Or with Docker:** `docker compose up --build`, then `docker compose exec server npm run seed`, and open http://localhost:8080.

## Try the webhook

```bash
curl -X POST http://localhost:5000/api/v1/alerts \
  -H "x-api-key: <key printed by the seed script>" -H "content-type: application/json" \
  -d '{"service":"payment-api","title":"High error rate","severity":"P1"}'
```

Run it several times: the response says `"deduped": true` and `alertCount` climbs, but there is still one incident.

## API summary

All under `/api/v1`. Errors always look like `{ "error": { "code", "message", "details" } }`.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Ingestion | `POST /alerts` (API key) |
| Incidents | `GET /incidents`, `POST /incidents`, `GET /incidents/:id`, `PATCH /incidents/:id/{status,assign,severity}`, `POST /incidents/:id/comments` |
| Runbooks | `GET/POST /runbooks`, `GET/PUT/DELETE /runbooks/:id` |
| Other | `GET /dashboard`, `GET/PATCH /services`, `GET/PATCH /users`, `GET/POST/DELETE /api-keys`, `GET /health`, `GET /ready` |

## Testing

```bash
cd server && npm test        # 17 tests; uses an in-memory MongoDB, or the database in TEST_MONGO_URI if set
```

The tests cover: 20 simultaneous identical alerts producing exactly one incident, title normalisation, recurrence linking, severity escalation, idempotent retries, unknown services, illegal state transitions, concurrent resolves (one `200`, one `409`), role rules, runbook matching, dashboard numbers, and token revocation.

Manual test checklist (tick these off as you test in the browser and note any bugs you fixed):

- [ ] Register, log in, log out; wrong password shows an error
- [ ] Dashboard numbers match the seeded data and update after sending alerts
- [ ] Incident list filters, search and pagination
- [ ] Incident workflow: take it, acknowledge, comment, resolve (note required), reopen as admin
- [ ] Engineer cannot see admin controls; API rejects the same actions with 403
- [ ] Runbook create, edit and delete; linked runbook appears on the incident
- [ ] Simulator: a burst of 20 identical alerts produces one incident with `alertCount` 20
- [ ] Loading, empty and error states look right (stop the API to see the error state)

## Known limitations

- No notifications (email/Slack); incidents are only seen in the app.
- The JWT is kept in memory, so reloading the page requires logging in again (a deliberate choice that avoids storing tokens in the browser).
- Single MongoDB node with no backups configured.
- Alerts hitting one incident are applied to a single document, which is fine at hundreds per second but would need queued, batched counters at much higher volume.
- Offset pagination can skip or repeat rows if data changes between pages.
- The raw alert insert is best effort, so `alertCount` can briefly differ from stored alerts if that insert fails (it is logged).
- No UI yet for managing users, services or API keys (the API exists).

## AI development experience (Code0)

> **Replace this section with your own notes from real sessions.** List 3–5 tasks. For each: what you asked Code0, how it helped, what you checked yourself, and the outcome.

**1. <Task, e.g. understanding the codebase>**
- What I asked:
- How Code0 helped:
- What I verified myself:
- Outcome:

**2. <Task>**
- What I asked:
- How Code0 helped:
- What I verified myself:
- Outcome:

**3. <Task>**
- What I asked:
- How Code0 helped:
- What I verified myself:
- Outcome:

## Screenshots

Add screenshots or a short demo link here: dashboard, incident detail with runbook, and the simulator collapsing a burst of alerts into one incident.
