# Runbook: run the database suites against pgvector locally

Ticket: ENG-47. Migration 0080 runs `CREATE EXTENSION IF NOT EXISTS vector` (ADR-0094), so every
suite that resets a database needs a Postgres that has pgvector. Plain `postgres:16` and the
socket-only Postgres 16 of `t3-kc-local-tests.md` do not have it; their `resetDatabase` fails on
that migration. CI uses `pgvector/pgvector:pg16`, the same major version with the extension added.

## Start a throwaway Postgres with pgvector

Docker is enough; no root on the machine. Bind to `127.0.0.1` only, on a free port:

```bash
docker run -d --name kc-pgvector-test \
  -e POSTGRES_USER=kit -e POSTGRES_PASSWORD=kit -e POSTGRES_DB=kit_test \
  -p 127.0.0.1:55447:5432 pgvector/pgvector:pg16
docker exec kc-pgvector-test createdb -U kit kit_api_test
```

The test guards accept it: the host is local and the database names contain `test`
(`packages/db/tests/test-database-url.ts`, `packages/db/src/database-url-guard.ts`). The API suite
creates `kit_api_test_w1` .. `kit_api_test_wN` itself.

## Run the suites

```bash
pnpm --filter ./packages/domain --filter ./packages/api-contract --filter ./packages/db --filter ./packages/ingest-core build
KIT_DB_TEST_DATABASE_URL=postgresql://kit:kit@127.0.0.1:55447/kit_test pnpm --filter ./packages/db test
API_TEST_DATABASE_URL=postgresql://kit:kit@127.0.0.1:55447/kit_api_test pnpm --filter ./apps/api test
```

The other suites that need Postgres (`ingest-core`, `ingest`, `seed-apify`, `seed-mcp` in
`factory.config.json`) take the same server; see each package's test database variable.

## Stop it

Remove only the container you started, by its name:

```bash
docker rm -f kc-pgvector-test
```
