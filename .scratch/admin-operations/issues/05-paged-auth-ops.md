# 05 · Auth events page, and reading Auth security does not write

Status: merged on development 2026-12-02
Blocked by: none
write-scope: apps/api/src/admin/admin-auth.controller.ts, apps/api/src/identity/**, packages/api-contract/src/admin/auth-ops.ts, packages/api-contract/src/identity/auth-events.ts, apps/admin/src/pages/CollectorsPage.tsx
Stories: 6, 23

## What to build
All Auth events and the detections are paged lists. `GET` detections reads stored rows only; a `POST` refresh pulls from Sentinel and stores. Admin refreshes once when the tab opens, then reads.

## Acceptance criteria
- [x] Both lists take `limit` and `offset` and return `rows` and `total`.
- [x] `GET` detections makes no write and no Sentinel call.
- [x] A failing refresh leaves the stored list readable, and Admin says the refresh failed.
- [x] 401 without a session and 403 for a Collector on the refresh route.
- [x] The Collector's own Auth events route is unchanged for the app.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The first commit is the failing test that shows the defect.

## State 2026-12-01

Built. The live Sentinel adapter used to answer an empty list for every failure, so a failed refresh could not be told from "nothing detected". It now throws, and the refresh route answers 502 with a sentence: not 401, which would sign Staff out when Sentinel refuses our key. A missing `BETTER_AUTH_API_KEY` is also a failed refresh ("Sentinel is not connected."). Sentinel gets 10 seconds.

A refresh stores all of its detections or none. A detection that names a user who is gone, or something that is not a user id, is stored without the user: it used to fail the whole list.

`packages/api-contract/src/identity/auth-events.ts` is unchanged: the Collector's own route and one Collector's events keep their shape, unpaged. Opening a table again starts at its first page (a gap from ticket 04). Vision's tables page in ticket 07. Tests in `admin-paged-auth-ops.test.ts` and `auth-ops-paging.test.tsx`.
