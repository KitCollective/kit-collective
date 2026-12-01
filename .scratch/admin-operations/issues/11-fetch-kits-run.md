# 11 · Fetch kits runs in the background

Status: draft
Blocked by: 06
write-scope: apps/api/src/admin/**, apps/api/src/main.ts, packages/api-contract/src/admin/catalog.ts, packages/db/**, apps/admin/src/pages/ClubDrillPage.tsx
Stories: 22

## What to build
Fetch kits starts a run and answers at once; the club drill polls until it ends. The server-wide fifteen-minute timeouts are removed.

## Acceptance criteria
- [ ] Start answers 202 with a run id; a second start for the same club and season while one runs returns that run.
- [ ] The run record holds state, result counts or a safe error, start and end; a run left running by a restart is shown as failed.
- [ ] Upstream failures map to the same messages as today, on the run.
- [ ] `requestTimeout` and `headersTimeout` are Node's defaults again.
- [ ] Leaving and reopening the club drill shows the run; the result reloads the club season.
- [ ] 401 and 403 on both routes.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The first commit is the failing test that shows the defect. Migration number is taken when the work starts.
