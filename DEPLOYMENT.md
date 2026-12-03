# Deploying & Maintaining Spirillion

This guide covers deploying **Spirillion** publicly for **\$0/month (no credit card required)** using **Vercel + Neon (Postgres) + Upstash (Redis)**, plus ongoing Slay the Spire 2 patch maintenance and optional Docker deployment.

---

## 1. Provision Free Infrastructure (No Credit Card)

### A. PostgreSQL — [Neon](https://neon.tech)
1. Create a free project (e.g., `spirillion`, Postgres 16).
2. Copy the **Pooled connection string** (`DATABASE_URL`), which includes `?sslmode=require`.

### B. Redis — [Upstash](https://upstash.com)
1. Create a free Redis database in the region closest to your Vercel deployment.
2. Copy the **ioredis / TLS URL** (`REDIS_URL`, starting with `rediss://...`).

### C. Generate Production Secrets
Run locally (PowerShell or Bash):
```bash
node -e "console.log('SESSION_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('SPIRILLION_ADMIN_KEY=' + require('crypto').randomBytes(24).toString('hex'))"
```
> `SESSION_SECRET` **must** be at least 32 characters in production; the server refuses to start with default/weak secrets when `NODE_ENV=production` and `DATABASE_URL` is set.

---

## 2. Deploy to Vercel

1. Push your repository to GitHub.
2. In [Vercel](https://vercel.com), click **Add New → Project** and import your repo.
3. Set **Root Directory** to `apps/web` (`apps/web/vercel.json` automatically configures `cd ../.. && npm ci` and `npm run build`).
4. Add the following **Environment Variables** in Vercel Project Settings:
   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | Your Neon pooled Postgres URL |
   | `REDIS_URL` | Your Upstash `rediss://` URL |
   | `SESSION_SECRET` | 64-char hex secret from Step 1C |
   | `SPIRILLION_ADMIN_KEY` | 48-char hex secret from Step 1C |
   | `DAILY_TZ` | `UTC` |
   | `SPIRILLION_STORAGE` | *(leave unset/empty so Postgres + Redis are used)* |
   | `SPIRILLION_MIRROR_STATS_TO_POSTGRES` | `1` *(optional — mirrors Redis rarity counts to Postgres)* |
5. Click **Deploy**.

---

## 3. Initialize the Production Database (One-Time)

From your local machine, point `DATABASE_URL` and `REDIS_URL` at your Neon + Upstash credentials and run:

```bash
# PowerShell
$env:DATABASE_URL="postgresql://..."
$env:REDIS_URL="rediss://..."
npm run db:bootstrap
```

This runs Drizzle migrations (`db:migrate`) and seeds the catalog snapshot + 7 curated Archive packs (`db:seed`). Daily puzzles (`daily-YYYY-MM-DD`) are generated automatically and atomically on the first request each UTC day.

---

## 4. Verify Production Deployment

1. **Liveness**: `GET https://<your-domain>/api/v1/health` → `{ "ok": true, ... }`
2. **Readiness (Postgres + Redis)**: `GET https://<your-domain>/api/v1/ready` → `{ "ok": true, "storage": "postgres-redis", "postgres": true, "redis": true }`
3. **Gameplay smoke test**: Complete a 7-round Daily run on `/`, reload the page to confirm persistence, and verify `/archive` lists curated packs + past dailies (excluding today's active daily).

---

## 5. Ongoing Maintenance

### A. When a New Slay the Spire 2 Patch Drops
A scheduled GitHub Action (`.github/workflows/codex-patch-check.yml`) checks Spire Codex every Monday (or on demand via **Actions → Spire Codex Patch Check → Run workflow**). When a new patch arrives:
1. Update `CATALOG_PATCH_VERSION` in `packages/shared/src/constants.ts`.
2. Sync entities (preserves removed entities as `legacy` automatically):
   ```bash
   npm run catalog:sync
   ```
3. Validate and test:
   ```bash
   npm run catalog:validate
   npm run typecheck
   npm test
   ```
4. Commit & push (Vercel auto-deploys), then refresh the production catalog snapshot:
   ```bash
   DATABASE_URL="<neon-url>" REDIS_URL="<upstash-url>" npm run db:seed
   ```

### B. Triaging Player Ratings & Prompt Suggestions
List new suggestions:
```bash
curl -H "Authorization: Bearer $SPIRILLION_ADMIN_KEY" \
  "https://<your-domain>/api/v1/admin/feedback?status=new&limit=50"
```

Mark a suggestion as `reviewed`, `accepted`, or `dismissed`:
```bash
curl -X PATCH \
  -H "Authorization: Bearer $SPIRILLION_ADMIN_KEY" \
  -H "Content-Type: application/json" \
  -d '{"status":"accepted"}' \
  "https://<your-domain>/api/v1/admin/feedback/<feedback-id>"
```

When adding new prompts to `packages/catalog/data/beta-v0.114.0/prompts.json`, run `npm run catalog:validate` to verify `>= 10` answers and 0 collisions, deploy, and re-run `npm run db:seed`.

---

## 6. Optional: Docker / Railway / VPS Portability

A multi-stage `Dockerfile` is included at the repo root:
```bash
docker build -t spirillion .
docker run -p 3000:3000 \
  -e DATABASE_URL="postgresql://..." \
  -e REDIS_URL="redis://..." \
  -e SESSION_SECRET="<64-char-hex>" \
  -e SPIRILLION_ADMIN_KEY="<48-char-hex>" \
  spirillion
```
