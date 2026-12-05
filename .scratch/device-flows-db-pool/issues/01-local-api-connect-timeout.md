# 01 · Local API survives slow Postgres connects in the nightly Device flows

Status: built
Milestone: 1. Nightly Device flows green
Blocked by: none
write-scope: packages/db/src/migrate.ts, apps/api/src/db/**, apps/api/tests/db-pool-burst.test.ts, apps/mobile/.maestro/local-api.sh, .scratch/device-flows-db-pool/**

## What to build

The nightly `Device flows` run went red on 2026-11-30, 12-01 and 12-02 (`add-jersey`, `inbox`, `collection`) because the local e2e API returned HTTP 500. `_temp/local-api.log` showed the cause:

- run 46996457400: `saveJersey` → `loadOwnJerseyOrThrow` → `listJerseys`, a `Promise.all` of 10 queries, failed with `timeout exceeded when trying to connect` (pg-pool);
- run 46714164552: Better Auth failed with `Connection terminated due to connection timeout`.

`createDb` gives the Nest pool a 2 s connect timeout (KIT-179). On the loaded macOS runner, opening a new Postgres connection during a burst takes longer than that.

Smallest safe fix: the local API of the Device flows sets `DATABASE_CONNECTION_TIMEOUT_MILLIS=15000`; `DbModule` passes it to `createDb`. Unset, the pool keeps 2 s, so staging and production do not change.

## Acceptance criteria

- [x] An API test reproduces the CI failure: a proxy delays each new connection by 2.5 s and a burst of 10 parallel queries goes through `DbModule`. Before the fix it fails with `Connection terminated due to connection timeout`.
- [x] With the value `local-api.sh` exports, every query of the burst answers.
- [x] Without the variable the burst still fails fast, as production does.
- [x] A value that is not a positive whole number stops the API at boot.

## Seams

`DbModule` (the one pool Nest and Better Auth share) and `createDb`'s `connectionTimeoutMillis` option.

## Notes

Not chosen: keeping warm connections (idle clients still expire, and it changes production), and capping the fan-out in `listJerseys` (fixes one call site; Better Auth failed on its own). Whether production should also get a longer connect timeout is Nicklas's call; this ticket leaves it at 2 s.
