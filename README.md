# Spirillion

A 7-round timed daily and archive trivia web game for **Slay the Spire 2** (calibrated for Beta `v0.114.0`). Race a 30-second clock each round to name valid cards, relics, potions, enemies, elites, or bosses matching the prompt — the rarer your answer among the community, the higher your score.

## Features

- **Daily Challenge & Archive Vault**: UTC-rotated daily puzzle (one official run per player per day) plus replayable practice/archive packs (3 daily packs and 4 archive packs, 7 total).
- **Rarity-Weighted Bayesian Scoring**: Community guess rates are smoothed with Bayesian prior blending (`k = 20`) into four scored tiers (**Ancient**, **Rare**, **Uncommon**, **Common**) plus **Missed**.
- **Adaptive Typo-Tolerant Matching**: Pre-compiled per-round dictionaries featuring normalized exact matching, guarded Damerau-Levenshtein fuzzy matching (disabled for short `<= 5` character inputs; up to 1 edit for `6–10` characters; up to 2 edits and `<= 15%` edit ratio for `>= 11` characters), ambiguity detection, and cross-round duplicate prevention.
- **Post-Run Reveal & Percentile Ladder**: Full 7-round breakdown showing top common picks and missed Ancient deep cuts, a 10-bucket score histogram, percentile ranking (blending a deterministic 50-player synthetic baseline when fewer than 10 real players have completed a puzzle), and Wordle-style emoji share cards.
- **Anonymous Signed Sessions**: Zero-signup `HttpOnly` HMAC-SHA256 signed cookies (`spirillion_player`), idempotent guess and timeout writes, and per-player rate limiting (120 requests/minute).
- **Dual Storage Architecture**: Zero-dependency, auto-seeded in-memory storage for local development and E2E testing, or PostgreSQL 16 + Redis 7 for persistent deployments.

## How It Works

### Gameplay & Scoring

- **Structure**: 7 rounds per run, 30 seconds per round (`1.5s` server grace period).
- **Maximum Score**: `1,500` points per round (`10,500` points per run).
- **Effective Guess Rate** (clamped to `[0.001, 1.0]`, default smoothing constant `k = 20`):

  ```text
  effectiveRate = (guessCount + k * prior) / (totalPlayers + k)
  ```

- **Points Formula** (clamped to `[100, 1500]`):

  ```text
  points = round(100 + 1400 * (1 - effectiveRate)^2.2)
  ```

### Rarity Tiers

| Tier | Badge | Effective Guess Rate | Notes |
| --- | :---: | --- | --- |
| **Ancient** | 🟪 | `< 5%` | Deep cut |
| **Rare** | 🟨 | `5% – 15%` | Sharp recall |
| **Uncommon** | 🟦 | `15% – 35%` | Solid pick |
| **Common** | ⬜ | `>= 35%` | Popular staple |
| **Missed** | ⬛ | — | Time expired or skipped (`0 pts`) |

### Catalog Coverage (`beta-v0.114.0`)

- **1,213 entities**: `717` cards, `315` relics, `67` potions, `84` enemies, `15` elites, `15` bosses
- **20 prompt definitions** across classes, archetypes, card types, relics, potions, and act-specific encounters
- **7 puzzle packs**: 3 daily packs (`Ascension Roll Call`, `Beta v0.114.0 Spotlight`, `Heart & Glory Gauntlet`) and 4 archive practice packs (`Spire Foundations`, `The Fool & New Horizons`, `Archetype Mastery`, `Act-by-Act Bestiary`)

## Tech Stack

- **Web & UI**: Next.js 15 (App Router), React 19, Tailwind CSS v4, Motion (`motion`), Lucide React
- **API**: Hono v4 (mounted at `/api/v1` via Next.js catch-all route), Zod
- **Database & Cache**: PostgreSQL 16 (Drizzle ORM + `postgres`), Redis 7 (`ioredis`), plus an in-memory repository adapter
- **Testing & Tooling**: TypeScript 5.7, npm workspaces, Vitest, `fast-check` (property-based testing), Playwright (E2E), ESLint 9, GitHub Actions

## Monorepo Structure

```text
.
├── apps/
│   └── web/               # @spirillion/web — Next.js 15 frontend (/, /archive, /play/[slug]) & Hono API (/api/v1/*)
├── packages/
│   ├── shared/            # @spirillion/shared — Shared Zod schemas, API types, constants & rarity metadata
│   ├── engine/            # @spirillion/engine — Pure game engine (normalization, fuzzy matcher, scoring, state machine, percentiles, share cards)
│   ├── catalog/           # @spirillion/catalog — Beta v0.114.0 JSON catalog, compiler, validator, importer & Spire Codex sync CLI
│   └── db/                # @spirillion/db — Drizzle PostgreSQL schema & migrations, Redis stats store, in-memory adapter & seeder
├── docker-compose.yml     # Local PostgreSQL 16 + Redis 7 services
└── .github/workflows/     # GitHub Actions CI pipeline
```

## Getting Started

### Prerequisites

- **Node.js** `>= 22` and **npm**
- **Docker** (optional — only required for the PostgreSQL + Redis setup)

### Option A: Quick Start (In-Memory, Zero Dependencies)

When `DATABASE_URL` and `REDIS_URL` are unset (or `SPIRILLION_STORAGE=memory`), the server automatically falls back to an auto-seeded in-memory storage adapter.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Option B: Full Stack (PostgreSQL + Redis)

1. Copy `.env.example` to `.env`:

   ```bash
   # Bash / macOS / Linux
   cp .env.example .env

   # PowerShell (Windows)
   Copy-Item .env.example .env
   ```

2. Start PostgreSQL 16 and Redis 7 via Docker Compose:

   ```bash
   docker compose up -d
   ```

3. Install dependencies, run migrations, seed the catalog, and start the dev server:

   ```bash
   npm install
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

| Variable | Default / Example | Description |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://spirillion:spirillion_dev_password@localhost:5432/spirillion` | PostgreSQL connection string. If omitted (along with `REDIS_URL`), the app uses in-memory storage. |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection string for live rarity counts and score leaderboards. |
| `SESSION_SECRET` | `dev-spirillion-hmac-secret` | HMAC-SHA256 secret used to sign the `spirillion_player` cookie. **Change this in production.** |
| `DAILY_TZ` | `UTC` | Timezone reference for daily puzzle scheduling. |
| `SPIRILLION_STORAGE` | _(unset)_ | Set to `memory` to force the zero-dependency in-memory storage adapter even if DB/Redis URLs are present. |
| `SPIRILLION_MIRROR_STATS_TO_POSTGRES` | _(unset)_ | Set to `1` to mirror Redis rarity stats into PostgreSQL tables. |
| `RUN_INTEGRATION` | _(unset)_ | Set to `1` when running PostgreSQL + Redis integration tests. |

## Scripts Reference

Run from the repository root:

| Script | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server (`@spirillion/web`) |
| `npm run build` | Build the Next.js production application |
| `npm run typecheck` | Run TypeScript typechecking across all workspaces |
| `npm run lint` | Run ESLint on `@spirillion/web` |
| `npm run test` | Run unit, property, catalog integrity, API, and in-memory concurrency tests |
| `npm run test:integration` | Run PostgreSQL + Redis integration tests (`@spirillion/db`) |
| `npm run test:e2e` | Run Playwright end-to-end tests (`@spirillion/web`) |
| `npm run db:generate` | Generate Drizzle SQL migrations from `packages/db/src/schema.ts` |
| `npm run db:migrate` | Apply PostgreSQL migrations |
| `npm run db:seed` | Seed PostgreSQL with the Beta `v0.114.0` catalog snapshot and compiled puzzles |
| `npm run catalog:validate` | Validate `entities.json`, `prompts.json`, and `puzzles.json` integrity |
| `npm run catalog:import` | Import a local JSON file (`spire-codex` or `canonical-json` adapter) |
| `npm run catalog:sync` | Sync Beta entity data from Spire Codex and run post-sync validation |

## API Endpoints

All API routes are served by Hono under `/api/v1`:

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/v1/health` | Health check returning catalog branch, patch version, and server timestamp |
| `GET` | `/api/v1/puzzles/daily` | Fetch today's UTC daily puzzle and the player's existing daily session (if any) |
| `GET` | `/api/v1/puzzles/archive` | List all puzzles with the current player's best score and completion count |
| `POST` | `/api/v1/sessions` | Start a new `daily` or `archive` session (returns existing session if daily already started) |
| `POST` | `/api/v1/sessions/:id/guess` | Submit an idempotent guess for the active round |
| `POST` | `/api/v1/sessions/:id/timeout` | Lock the active round as missed due to timer expiration or explicit skip |
| `POST` | `/api/v1/sessions/:id/next-round` | Advance from a revealed round to the next round with a fresh 30-second timer |
| `GET` | `/api/v1/sessions/:id/reveal` | Retrieve the completed run's 7-round breakdown, percentile, histogram, and share text |

## Catalog Management

Catalog data lives in `packages/catalog/data/beta-v0.114.0/`:

- `entities.json` — Normalized cards, relics, potions, enemies, elites, and bosses with tags, aliases, and prior probabilities
- `prompts.json` — Filter definitions and hints for each trivia prompt
- `puzzles.json` — Curated 7-round daily and archive puzzle packs

### Common Catalog Commands

```bash
# Validate catalog schemas, prompt answer counts, and puzzle packs
npm run catalog:validate

# Sync entities directly from Spire Codex (defaults to v0.114.0)
npm run catalog:sync -- --version=v0.114.0

# Import a local JSON payload into canonical entity format
npm run catalog:import -- path/to/input.json --adapter=spire-codex --out=output.json
```

## Testing & CI

### Unit, Property & Concurrency Tests

```bash
npm run typecheck
npm run lint
npm run catalog:validate
npm run test
```

### PostgreSQL + Redis Integration Tests

Requires running PostgreSQL and Redis instances (for example via `docker compose up -d` and `npm run db:migrate`):

```bash
# Bash / macOS / Linux
RUN_INTEGRATION=1 npm run test:integration

# PowerShell (Windows)
$env:RUN_INTEGRATION="1"; npm run test:integration
```

### Playwright End-to-End Tests

Install Chromium once if needed (`npx playwright install chromium`), then run:

```bash
# Bash / macOS / Linux
SPIRILLION_STORAGE=memory npm run test:e2e

# PowerShell (Windows)
$env:SPIRILLION_STORAGE="memory"; npm run test:e2e
```

### GitHub Actions CI

The workflow in `.github/workflows/ci.yml` runs three jobs on pushes and pull requests to `main`:

1. **`quality-and-unit`** — Typecheck, ESLint, catalog validation, and Vitest unit/property suites
2. **`integration`** — PostgreSQL 16 + Redis 7 migrations and integration tests
3. **`build-and-e2e`** — Next.js production build and Playwright Chromium E2E tests

## Disclaimer

Spirillion is an unofficial community trivia project for **Slay the Spire 2** and is not affiliated with or endorsed by Mega Crit. Catalog data can be synced via [Spire Codex](https://spire-codex.com).
