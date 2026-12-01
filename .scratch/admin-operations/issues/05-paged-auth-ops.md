# 05 · Auth events page, and reading Auth security does not write

Status: draft
Blocked by: none
write-scope: apps/api/src/admin/admin-auth.controller.ts, apps/api/src/identity/**, packages/api-contract/src/admin/auth-ops.ts, packages/api-contract/src/identity/auth-events.ts, apps/admin/src/pages/CollectorsPage.tsx
Stories: 6, 23

## What to build
All Auth events and the detections are paged lists. `GET` detections reads stored rows only; a `POST` refresh pulls from Sentinel and stores. Admin refreshes once when the tab opens, then reads.

## Acceptance criteria
- [ ] Both lists take `limit` and `offset` and return `rows` and `total`.
- [ ] `GET` detections makes no write and no Sentinel call.
- [ ] A failing refresh leaves the stored list readable, and Admin says the refresh failed.
- [ ] 401 without a session and 403 for a Collector on the refresh route.
- [ ] The Collector's own Auth events route is unchanged for the app.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The first commit is the failing test that shows the defect.
