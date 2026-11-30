# Runbook: ingest-worker (FKA master-data ingest)

Decision record: [ADR-0072](../adr/0072-fka-master-data-ingest-runs-on-a-postgres-queue.md).

## What runs where

| Piece | Where | Entry point |
| --- | --- | --- |
| Registry import (sitemaps + matched CSV) | one-off, operator shell | `pnpm --filter @kit/ingest import:sitemap -- --sitemaps <files…> --csv <file> [--dry-run]` |
| Legacy kit migration | one-off, after the import | `pnpm --filter @kit/ingest migrate:legacy-kits [-- --dry-run]` |
| ingest-worker | Coolify application, 24/7 | `node packages/ingest/dist/worker-main.js` (`packages/ingest/coolify/`) |
| Control API | `apps/api`, `/v1/ingest/*` | HMAC-signed, see below |

Both scripts read `DATABASE_URL`, run in one transaction and are idempotent (a re-run changes nothing).

## Coolify setup (per lane)

1. New application from the repo, Dockerfile `packages/ingest/coolify/Dockerfile`, build context repo root.
   `docker-compose.ingest-worker.yml` is the local equivalent.
2. Secret env vars (Coolify → Environment Variables → "Is secret"): `FIRECRAWL_API_KEY`,
   `INGEST_WEBHOOK_SECRET`, `DATABASE_URL`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`.
   Plain: `R2_ENDPOINT`, `INGEST_RAW_BUCKET` (or `R2_BUCKET`), `INGEST_WEBHOOK_URL`,
   `INGEST_PAGES_PER_SECOND`. Placeholders: `packages/ingest/coolify/.env.example`.
3. **One key per lane.** Development, staging and production each get their own Firecrawl key,
   webhook secret and HMAC secret. Never copy a value between lanes.
4. On the API application add `INGEST_HMAC_SECRET` (secret) and optionally
   `INGEST_MONTHLY_CREDIT_BUDGET`. Without the secret `/v1/ingest` answers 503.
5. No health port: the worker logs JSON lines (`worker.started`, `fetch.batch`, `job.paused`, …).
   It never logs keys, headers or connection strings.

## Guardrails built into the worker

- Firecrawl v1 batch scrape, 25 URLs per batch, `proxy: "basic"` only (stealth/enhanced/auto are
  rejected in code), no cookies or custom headers.
- Pacing: `INGEST_PAGES_PER_SECOND` (default 1) plus a minimum gap between Firecrawl calls.
- More than 3 × 403/challenge in one batch → job `paused_blocked` + `job.blocked` webhook.
  429 → items back to the queue with exponential backoff. 401/402/403 from Firecrawl itself → job paused.
- `maxCredits` per job: the worker pauses the job (`credit_cap_reached`) before exceeding it.
  Credits are stored per URL (`source_url_fetch`), per item and per job.
- Raw HTML/markdown go to R2 under content-addressed keys and are never overwritten; a reparse
  job re-runs the parser over stored pages without new Firecrawl credits.
- Object storage: `R2_ENDPOINT` (or `R2_ACCOUNT_ID`), `R2_ACCESS_KEY_ID`,
  `R2_SECRET_ACCESS_KEY`, and `INGEST_RAW_BUCKET` / `INGEST_IMAGE_BUCKET` (falling back to
  `R2_BUCKET`). Lane buckets are `kc-development` and `kc-staging`. The worker refuses
  `kc-production` unless `INGEST_ALLOW_PRODUCTION_BUCKET=true`. To load those variables from an
  existing env file instead of copying secrets, set `R2_ENV_FILE` to its path (overrides any
  `R2_*` already in the process environment). `INGEST_STORE_DIR` is a local-disk fallback with
  the same key layout, used only when R2 is not configured.

## Control API

All routes are under `/v1/ingest` and need:

- `X-KC-Timestamp`: unix seconds (±300 s).
- `X-KC-Signature`: `v1=` + hex HMAC-SHA256(`INGEST_HMAC_SECRET`,
  `"<timestamp>.<METHOD>.<path with query>.<raw body>"`), e.g. `1790000000.GET./v1/ingest/clubs?status=missing.`
- `Idempotency-Key` on every POST (same key + same body replays the first answer with
  `Idempotent-Replayed: true`; same key + other body → 422).

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/clubs?country=&competition=&seasonFrom=&seasonTo=&status=missing\|failed\|complete&kind=` | coverage per organization |
| GET | `/clubs/:orgId` | per-season detail |
| POST | `/jobs` | `{scope, mode: fetch\|reparse\|revalidate, dryRun?, refetch?, maxCredits?, callbackUrl?}`; scope kinds `url`, `urls`, `clubs`, `season_range` |
| GET | `/jobs`, `/jobs/:id`, `/jobs/:id/items` | status, credits, items |
| POST | `/jobs/:id/pause\|resume\|cancel\|retry` | control |
| GET | `/issues?code=&severity=&stage=&open=` | error list + summary |
| POST | `/issues/:id/resolve` | `{resolution, mapping?: {source, entityKind, externalId, internalId}}` |
| GET | `/budget` | credits this month / total vs `INGEST_MONTHLY_CREDIT_BUDGET` |

Outgoing webhooks (`job.completed`, `job.failed`, `job.blocked`) are POSTed to the job's
`callbackUrl` or `INGEST_WEBHOOK_URL` with `X-KC-Event`, `X-KC-Timestamp` and
`X-KC-Signature: v1=<hmac of "<ts>.<body>">` using `INGEST_WEBHOOK_SECRET`; up to 8 attempts with backoff.

## First live run (checklist)

1. `POST /v1/ingest/jobs` with `dryRun: true` for one club and season to see items and estimated credits.
2. Same body without `dryRun`, `maxCredits` ≈ estimate + 10 %.
3. Watch `GET /jobs/:id`; read `GET /issues` for `unmapped_*`, `type_mismatch`, `missing_image`.
4. Replace the reconstructed Inverness fixture in `packages/ingest/tests/fixtures` with the real
   Firecrawl markdown from R2 and bump `FKA_KIT_PARSER_VERSION` if the parser has to change.
