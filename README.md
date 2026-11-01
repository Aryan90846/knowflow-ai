# KnowFlow AI — Multi-Tenant AI Knowledge & Research Assistant

Backend-first, portfolio-quality SaaS: organizations upload PDFs/TXTs, a
background pipeline turns them into vectors, and users ask questions answered
from their own organization's documents — with citations.

**Stack:** Node.js + Express + MongoDB/Mongoose + Redis/BullMQ + Qdrant +
Google Gemini (Gen AI SDK) + JWT/bcrypt + Zod + Docker.

> Built in phases. Phase 1 = architecture. Phase 2 (this snapshot) =
> project initialization, local infrastructure, and verified connections.

## Prerequisites

- **Node.js 18+** (20 LTS recommended) — check with `node --version`
- **npm** (comes with Node) — check with `npm --version`
- **Docker + Docker Compose** — check with `docker --version` and
  `docker compose version`
- A **Google AI Studio API key** (free tier) — see below

## Quick start (local development)

```bash
# 1. Install dependencies
npm install

# 2. Start MongoDB, Redis and Qdrant (local Docker, data kept in volumes)
docker compose up -d
docker compose ps        # all three should be "healthy" or "running"

# 3. Create your environment file (never commit it)
cp .env.example .env
# Then edit .env: add your GEMINI_API_KEY, keep everything else as-is
# for local Docker. Generate JWT secrets with:
#   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 4. Verify every connection before writing feature code
npm run test:connections
# Expected: MongoDB PASS, Redis PASS, Qdrant PASS, Gemini PASS (or SKIP
# until you add the key — SKIP is acceptable in Phase 2, not in Phase 8)

# 5. Run the API server (terminal 1)
npm run dev
# Health check: http://localhost:5000/health

# 6. Run the background worker (terminal 2 — separate process, on purpose)
npm run worker:dev
# You should see: "MongoDB connected" then "Document worker ready, waiting for jobs..."

# 7. Run the test suite
npm test
```

## Two processes — why?

| Process | Command | Job |
| --- | --- | --- |
| API server | `npm run dev` | Serves HTTP only. Never does slow work. |
| Worker | `npm run worker:dev` | Consumes BullMQ jobs (PDF → chunks → embeddings → Qdrant). |

If the worker crashes, the API stays up. If traffic grows, you run more
workers without touching the API. This separation is the core backend lesson
of Phases 6–8.

## Auth API (Phase 3)

Base path: `/api/auth`. All responses are JSON: success looks like
`{ success: true, data: {...} }`, errors like `{ success: false, message }`
(validation errors add a `details` array with one entry per bad field).

| Method & path | Auth | What it does |
| --- | --- | --- |
| POST /register | — | Create account, returns user + token pair (201) |
| POST /login | — | Log in, returns user + token pair |
| POST /refresh | — | Rotate refresh token, returns a new pair |
| POST /logout | — | Revoke one refresh token (always 200) |
| GET /me | Bearer access token | Current user |
| POST /forgot-password | — | Request a reset; same 200 message whether the email exists or not. No email provider yet, so the dev-only token is logged server-side |
| POST /reset-password | Reset token in body | Set a new password; revokes all sessions, so the user logs in again |

Rate limits (per IP): login 10/15 min, register 10/hour, refresh 30/15 min,
forgot-password 5/hour, reset-password 10/15 min.

## Gemini API key (free tier)

1. Go to **https://aistudio.google.com** and sign in with your Google account.
2. Click **"Get API key"** (left sidebar) → **"Create API key"**.
3. Create it in a new or existing Google Cloud project (the default is fine).
4. Copy the key **once** — it is shown only at creation time.
5. Paste it into your local `.env` file as `GEMINI_API_KEY=...`.
6. **Never** paste it into chat, screenshots, GitHub, or any shared document.
   If it ever leaks, delete it in AI Studio and create a new one (rotation).

The free tier covers learning and this project comfortably. Gemini's
`gemini-embedding-2` model returns 3072-dimensional vectors by default —
that is why `GEMINI_EMBED_DIMENSIONS=3072` exists in `.env.example`, and
why the connection test creates its temporary Qdrant collection with size
3072. Never set `outputDimensionality` in one place and not the others:
every consumer reads the same constant, or search breaks silently.

## Project structure (Phase 2)

```
src/
├── config/     env validation, logger, MongoDB, Redis, Qdrant, Gemini
├── queues/     BullMQ queue definitions (the API↔worker contract)
├── workers/    background worker entry point (pipeline lands in Phase 6)
├── utils/      shared helpers (ApiError, ...)
├── app.js      Express app: middleware, /health, 404, error handler
└── server.js   API entry point (HTTP only)
scripts/
└── test-connections.js   verifies MongoDB, Redis, Qdrant, Gemini
tests/
├── setup.js
└── health.test.js
docker-compose.yml   MongoDB + Redis + Qdrant for local development
.env.example         every variable, no real values
```

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `docker: command not found` | Docker not installed | Install Docker Desktop (Windows/Mac) or Docker Engine (Linux) |
| `MongoDB FAIL ... ECONNREFUSED` | Containers not running | `docker compose up -d`, then `docker compose ps` |
| `MongoDB FAIL ... Authentication failed` | URI doesn't match compose credentials, or the volume was created before auth was enabled | Check `MONGO_URI` in `.env` against `docker-compose.yml` (note `authSource=admin`); if the volume predates auth, reset it with `docker compose down -v` (deletes all local data) then `docker compose up -d` |
| `Redis FAIL` | Port 6379 already in use | Stop the other Redis, or change the port mapping in compose |
| `Qdrant FAIL` | Container still starting | Wait 10s, re-run; check `docker compose logs qdrant` |
| `Gemini FAIL ... API key not valid` | Wrong/expired key | Regenerate in AI Studio, update `.env`, re-run |
| `bcrypt` install fails on Windows | Missing build tools | Install Visual Studio Build Tools (C++ workload), then `npm install` again |
| Port 5000 already in use | Another app on 5000 | Change `PORT` in `.env` |

## Roadmap

- [x] Phase 1: Architecture
- [x] Phase 2: Initialization + verified connections
- [ ] Phase 3: Authentication & authorization (JWT, refresh rotation, RBAC)
- [ ] Phase 4: Organizations & workspaces (multi-tenancy)
- [ ] Phase 5: Document upload & storage
- [ ] Phase 6: Background jobs with BullMQ
- [ ] Phase 7: PDF extraction & chunking
- [ ] Phase 8: Embeddings & Qdrant
- [ ] Phase 9: RAG question answering
- [ ] Phase 10: Conversations & SSE streaming
- [ ] Phase 11: Search & filtering
- [ ] Phase 12: Usage tracking & analytics
- [ ] Phase 13: Security & optimization
- [ ] Phase 14: Automated testing
- [ ] Phase 15: Swagger documentation
- [ ] Phase 16: Docker & deployment
- [ ] Phase 17: Final review & GitHub documentation
