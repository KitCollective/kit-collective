# 31 · Staff can export a Collector's data for them

Status: merged on development 2026-12-04
Blocked by: none; built on 30 (#594) for the audit list and the Collector drill
write-scope: packages/domain/src/**, packages/api-contract/src/admin/**, apps/api/src/identity/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
Stories: 46

## What to build
`GET /v1/admin/collectors/:userId/export` answers what `GET /v1/identity/export` answers for that Collector, through the same function, and writes a `user.exported` audit record.

## Acceptance criteria
- [x] The body equals the Collector's own export for the same rows.
- [x] The audit record is written before the answer; if it cannot be written, there is no answer.
- [x] 404 for an unknown User; 401 and 403 as every admin route.
- [x] Admin: Export on the Collector drill downloads the file with the bearer, not through a URL with a token.

## Seams
HTTP against a real Postgres, comparing the two exports.

## Notes
- A GET that writes is allowed here on purpose: the read itself is the action that must be recorded (as a Staff read of a Conversation, ADR-0075).

## State 2026-12-02

Built. `GET /v1/admin/collectors/:userId/export` calls `IdentityService.exportAccountData(userId, { actorId })`, the function `GET /v1/identity/export` calls. For Staff it first checks the User (404), then writes `user.exported` (no before, after or reason, so no exported data in the log), and only then reads the export: if the record cannot be written there is no answer. Each export is its own record. The Collector's own export is unchanged and unrecorded.

Admin: Export data on the Collector drill reads the export with the bearer through the usual client and hands it over as `kitcollective-export-<userId>.json` from an object URL, so no token sits in a URL. The Staff actions section reads again and shows "Data exported". A failed export shows the answer in the page's banner and saves nothing.

Not covered: the export holds what the self-export holds today (profile facts, jersey ids, notification switches), not photos or Conversations. The browser pane does not show a downloaded file; the Admin test reads the file's content.

Tests in `admin-staff-export.test.ts` (one compares the Staff export with the Collector's own) and `collector-export.test.tsx`. Checked in a browser against the real API: the export was read with the bearer (200), and Staff actions showed "Data exported" without a reload.
