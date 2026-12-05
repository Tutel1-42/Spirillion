# Spirillion

[![CI](https://github.com/Tutel1-42/Spirillion/actions/workflows/ci.yml/badge.svg)](https://github.com/Tutel1-42/Spirillion/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live-spirillion.vercel.app-d4af37?style=flat)](https://spirillion.vercel.app)
[![Slay the Spire 2](https://img.shields.io/badge/Slay%20the%20Spire%202-Beta%20v0.114.0-7e22ce?style=flat)](https://spire-codex.com)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat&logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org)

A fast-paced, 7-round daily and archive trivia game for **Slay the Spire 2** (Beta `v0.114.0`). Race a 30-second timer each round to name a valid card, relic, potion, or enemy matching the prompt — the rarer your answer among the community, the higher you climb the Spire.

- **Play live:** [spirillion.vercel.app](https://spirillion.vercel.app)
- **88 validated prompts** covering **1,219 entities** (including legacy/removed StS2 entities) with dynamic daily rotation and 7 curated archive practice packs
- **Interactive Spire climb** with selectable StS2 character icons, dynamic Act backgrounds, synthesized sound effects, autocorrect suggestions, and shareable results

<img width="1764" height="1323" alt="Screenshot 2026-12-05 at 14-14-19 Spirillion — Slay the Spire 2 Daily   Archive Trivia" src="https://github.com/user-attachments/assets/6764491d-6358-4c2b-a7b2-bc9da0949257" />

---

## Installation

### Prerequisites

- **Node.js** `>= 22` and **npm**
- **Docker** *(optional — only needed if you want local PostgreSQL + Redis instead of in-memory storage)*

### Quick Start (No Database Required)

Clone the repo and run locally using the built-in in-memory storage:

```bash
git clone https://github.com/Tutel1-42/Spirillion.git
cd Spirillion
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Full Stack Setup (PostgreSQL + Redis)

1. Copy the example environment file:

   ```bash
   # macOS / Linux
   cp .env.example .env

   # Windows (PowerShell)
   Copy-Item .env.example .env
   ```

2. Start PostgreSQL 16 and Redis 7 with Docker Compose:

   ```bash
   docker compose up -d
   ```

3. Install dependencies, apply migrations, seed the catalog, and start the app:

   ```bash
   npm install
   npm run db:bootstrap
   npm run dev
   ```

---

## Usage

### How to Play

1. Pick your **Slay the Spire 2 character icon** and start today's **Daily Challenge** (one official run per UTC day) or any **Archive** practice pack.
2. Each run has **7 sealed rounds** with **30 seconds** per round.
3. Type any matching card, relic, potion, enemy, elite, or boss. Close typos trigger a *"Did you mean...?"* suggestion you can apply with **Enter** before locking.
4. No duplicate answers across rounds — rarer answers earn more points (up to **1,500 pts/round**, **10,500 pts max**) and push your character higher up the Spire:

| Rarity Tier | Pick Rate | Spire Milestones |
| --- | --- | --- |
| 🟪 **Ancient** | `< 5%` | **Act 1** — `0 pts` |
| 🟨 **Rare** | `5% – 15%` | **Act 2 · Hive** — `3,500 pts` |
| 🟦 **Uncommon** | `15% – 35%` | **Act 3 · City** — `7,000 pts` |
| ⬜ **Common** | `>= 35%` | **Summit** — `10,000 pts` |
| ⬛ **Missed** | Skipped / timeout (`0 pts`) | — |

### Common Commands

Run from the repository root:

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the local Next.js dev server |
| `npm run build` | Build the production web app |
| `npm run start` | Start the production server |
| `npm run typecheck` | Typecheck all 5 workspaces |
| `npm run lint` | Run ESLint on the web app |
| `npm test` | Run all unit, property, catalog, and API tests |
| `npm run test:integration` | Run Postgres + Redis integration tests (`RUN_INTEGRATION=1`) |
| `npm run test:e2e` | Run Playwright E2E tests (`SPIRILLION_STORAGE=memory`) |
| `npm run db:bootstrap` | Run Postgres migrations and seed the catalog |
| `npm run catalog:validate` | Validate all entities, prompts, and puzzle packs |
| `npm run catalog:sync` | Sync the latest StS2 entity data from Spire Codex |

### Deploying to Production

See [DEPLOYMENT.md](./DEPLOYMENT.md) for a step-by-step guide to deploying for free on **Vercel + Neon (Postgres) + Upstash (Redis)** or with **Docker**.

---

## Configuration

Configure the app via environment variables (see [.env.example](./.env.example)):

| Variable | Required in Prod? | Default / Example | Description |
| --- | :---: | --- | --- |
| `DATABASE_URL` | Yes | `postgresql://...` | PostgreSQL connection string (Neon pooled URL recommended). Falls back to in-memory if unset. |
| `REDIS_URL` | Yes | `rediss://...` | Redis connection string (Upstash TLS URL supported) for live rarity counts and rate limiting. |
| `SESSION_SECRET` | Yes | `dev-spirillion-hmac-secret` | Random secret (`>= 32` chars in production) for HMAC-signed `spirillion_player` cookies. |
| `SPIRILLION_ADMIN_KEY` | Optional | _(unset)_ | Bearer token for `GET` / `PATCH /api/v1/admin/feedback`. |
| `DAILY_TZ` | Optional | `UTC` | Timezone reference for daily puzzle rotation. |
| `SPIRILLION_STORAGE` | Optional | _(unset)_ | Set to `memory` to force in-memory storage even when DB/Redis URLs are configured. |
| `SPIRILLION_MIRROR_STATS_TO_POSTGRES` | Optional | _(unset)_ | Set to `1` to mirror Redis rarity counters into PostgreSQL tables. |
| `RUN_INTEGRATION` | Dev/CI only | _(unset)_ | Set to `1` to enable PostgreSQL + Redis integration tests. |

---

## Repository Overview

Spirillion is a TypeScript npm-workspaces monorepo powered by **Next.js 16**, **React 19**, **Tailwind CSS v4**, **Hono v4**, **Drizzle ORM**, **PostgreSQL 16**, and **Redis 7**.

```text
.
├── apps/
│   └── web/                  # @spirillion/web — Next.js frontend (/, /archive, /play/[slug]) & Hono API (/api/v1/*)
├── packages/
│   ├── shared/               # @spirillion/shared — Shared Zod schemas, constants, and rarity metadata
│   ├── engine/               # @spirillion/engine — Pure game engine (matching, Bayesian scoring, percentiles, share cards)
│   ├── catalog/              # @spirillion/catalog — Beta v0.114.0 entities, 88 prompts, dynamic daily generator, Spire Codex sync
│   └── db/                   # @spirillion/db — Drizzle schema & migrations, Postgres/Redis & in-memory repositories, seeder
├── .github/workflows/        # CI pipeline & weekly Spire Codex patch checker
├── Dockerfile                # Multi-stage production container build
├── docker-compose.yml        # Local PostgreSQL 16 + Redis 7 services
└── DEPLOYMENT.md             # Production hosting & maintenance runbook
```

### API Endpoints (`/api/v1`)

- `GET /health` & `GET /ready` — Liveness and Postgres/Redis readiness checks
- `GET /puzzles/daily` & `GET /puzzles/archive` — Dynamic UTC daily puzzle and archive packs + past dailies
- `POST /sessions` — Start or resume a daily/archive run
- `POST /sessions/:id/guess`, `/timeout`, `/next-round` — Idempotent round gameplay endpoints
- `GET /sessions/:id/reveal` — Post-run breakdown, percentile ladder, histogram, and share text
- `POST /sessions/:id/feedback` — Submit a 1–5 star rating and prompt suggestion
- `GET /admin/feedback` & `PATCH /admin/feedback/:id` — Admin feedback triage (Bearer auth)

---

## Contributing

Contributions, bug reports, and new Slay the Spire 2 prompt ideas are welcome!

1. Fork the repository and create a feature branch:
   ```bash
   git checkout -b feat/my-improvement
   ```
2. Make your changes. If you edit catalog entities or prompts in `packages/catalog/data/beta-v0.114.0/`, make sure every prompt has at least 10 valid answers and zero collisions.
3. Run the verification suite before opening a pull request:
   ```bash
   npm run catalog:validate
   npm run typecheck
   npm run lint
   npm test
   ```
4. Open a pull request against `main` with a clear description of what changed and why.

---

## License

No open-source license file has been added to this repository yet (all rights reserved by the author unless a `LICENSE` file is added).

**Disclaimer:** Spirillion is an unofficial fan-made trivia project for **Slay the Spire 2** and is not affiliated with or endorsed by Mega Crit. Game data is synced from [Spire Codex](https://spire-codex.com), and character icons are from the [Slay the Spire Wiki](https://slaythespire.wiki.gg/wiki/Category:StS2_Character_Icons).

---

## Contact or Support

- **Bug reports & feature requests:** Open an issue on [GitHub Issues](https://github.com/Tutel1-42/Spirillion/issues)
- **Prompt suggestions & run ratings:** Submit directly on the post-game reveal screen at [spirillion.vercel.app](https://spirillion.vercel.app)
