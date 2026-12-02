# 11 · Fetch kits runs in the background

Status: merged on development 2026-12-02
Blocked by: 06
write-scope: apps/api/src/admin/**, apps/api/src/main.ts, apps/api/src/config/server-options.ts, packages/api-contract/src/admin/catalog.ts, packages/api-contract/src/index.ts, packages/db/**, apps/admin/src/pages/**
Stories: 22

## What to build
Fetch kits starts a run and answers at once; the club drill polls until it ends. The server-wide fifteen-minute timeouts are removed.

## Acceptance criteria
- [x] Start answers 202 with a run id; a second start for the same club and season while one runs returns that run.
- [x] The run record holds state, result counts or a safe error, start and end; a run left running by a restart is shown as failed.
- [x] Upstream failures map to the same messages as today, on the run.
- [x] `requestTimeout` and `headersTimeout` are Node's defaults again.
- [x] Leaving and reopening the club drill shows the run; the result reloads the club season.
- [x] 401 and 403 on both routes.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The first commit is the failing test that shows the defect. Migration number is taken when the work starts.

## State 2026-12-01

Built. Migration 0067 adds `kit_fetch_run`. A partial unique index lets one running run in per club and season, so of starts at the same time one inserts and the others answer with it. `POST …/kits/fetch` answers 202 with the run; `GET` on the same path answers with the newest run or null. A club season that does not exist (404) and a club without a Transfermarkt id (422) are still refused at once and leave no run.

The process that works on a run writes a heartbeat every 15 seconds. A run without one for 60 seconds was left behind by a restart: reads show it as failed without writing, and the next start closes it. So for up to a minute after a restart it still shows as running. A heartbeat and not a mark at boot, because a new container starts while the old one is still working.

Taking the two lines out of `main.ts` was not enough: Fastify's own `requestTimeout` is 0, no limit. `apiServerOptions` sets Node's 300 seconds.

The listing client now limits the whole exchange to fifteen minutes; before, an answer that trickled in had no limit. An answer cut off halfway never settled and now fails.

Admin polls every 3 seconds while a run is running and shows Banner when it ends. A run that ended while nobody watched is one caption line above the table, "Last fetch …", which the design lock does not describe. The season can be changed while kits are fetched. A start that answers after another club was opened is dropped, which closes the gap ticket 09 left.

Not covered: who started a run (audit log, milestone 2), and a limit on runs of different club seasons at the same time, as before.

The test of the body limit read `main.ts` for a text that moved to `apiServerOptions`; it now sends bodies over HTTP.

The migration ran on a copy of development: one table, nothing removed.

Tests in `admin-kit-fetch-run.test.ts` and `club-fetch-kits.test.tsx`.
