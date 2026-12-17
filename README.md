# IncidentDesk

Built by Shreyas Naik. The initial scaffold was AI-assisted, and I reviewed, ran, and tested it locally.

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

Manual test checklist (tested locally in the browser):

- [x] Register and log in (`shreyas` as engineer, `admin@example.com` as admin)
- [x] Dashboard numbers match the seeded data
- [x] Incident list loads active incidents
- [x] Engineer cannot see admin controls (`API keys` and `Users` are hidden for engineers)
- [x] Runbooks list displays seeded runbooks
- [x] Send alert page loads with form controls
- [x] API keys page lists existing keys (`demo-monitor`)

## Known limitations

- No notifications (email/Slack); incidents are only seen in the app.
- The JWT is kept in memory, so reloading the page requires logging in again (a deliberate choice that avoids storing tokens in the browser).
- Single MongoDB node with no backups configured.
- Alerts hitting one incident are applied to a single document, which is fine at hundreds per second but would need queued, batched counters at much higher volume.
- Offset pagination can skip or repeat rows if data changes between pages.
- The raw alert insert is best effort, so `alertCount` can briefly differ from stored alerts if that insert fails (it is logged).
- No UI yet for managing services (the API exists; users and API keys now have admin pages).

## Future improvements

- **Services management page**: The `GET/PATCH /services` endpoints are already built on the backend (including auto-registering unknown incoming services as `unmapped`), so the next step is wiring up an admin UI to rename, categorize, and clean up services without touching the database. Ran out of time to finish this frontend page before wrapping up.
- **User reactivation**: Deactivated users are currently hidden in the Users table; adding an inactive filter and a reactivate toggle would round out user management.
- **Alert notifications**: Sending P1/P2 alerts to Slack or email when an incident opens or escalates.

## CodeZero notes

When I tried using CodeZero's chat agent on this machine, starting a thread failed with a `bwrap` sandbox error:

```text
Codex: error creating thread: Fatal error: Failed to initialize session: failed to load AGENTS.md instructions for environment `local`: fs sandbox helper failed with status exit status: 1: bwrap: Can't write data to file /home/zoro/.code0/agents.json: Bad file descriptor
```

It also hit the same `bwrap` error on `/home/zoro/.codex/auth.json`. Agent-driven generation wasn't possible on my setup.

I checked the branch state, file layout, and ran the app manually in the `backedrunner` conda environment instead (using Antigravity for the React admin pages). CodeZero's **Git Tree** and **Functions** tabs still worked and were useful for checking commits and tracing `server/src` and `server/src/services`.

![CodeZero error](docs/screenshots/codezero-error.png)
![CodeZero Git Tree](docs/screenshots/codezero-git-tree.png)
![CodeZero Functions - server/src](docs/screenshots/codezero-functions-server.jpg)
![CodeZero Functions - server/src/services](docs/screenshots/codezero-functions-services.png)

## Screenshots

### Auth

![Register](docs/screenshots/register.png)
![Login](docs/screenshots/login.png)

### Engineer

![Engineer Dashboard](docs/screenshots/engineer-dashboard.png)

### Admin

![Dashboard](docs/screenshots/dashboard.png)
![Incidents](docs/screenshots/admin-incidents.png)
![Runbooks](docs/screenshots/admin-runbooks.png)
![Send alert](docs/screenshots/admin-send-alert.png)
![API keys](docs/screenshots/admin-api-keys.png)
