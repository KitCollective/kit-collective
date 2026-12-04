# 09 · Product health shows the top production errors

Status: draft
Milestone: 3. Product health in Admin
Blocked by: 01, Admin ticket 43
write-scope: packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/**, apps/api/tests/**, apps/admin/src/**, .scratch/product-monitoring/**
Stories: 43, 44, 47, 48, 49

## What to build
A **Product health** module in Nest reads production's top issues from Sentry's API with a server-only token and answers `/v1/admin/product-health/errors` (Staff only, read, no audit record). Admin gains Product health under System: the top errors on the data table with how many Collectors each hits and when it was last seen, each opening the issue in Sentry, and a clear state when Sentry is not connected or cannot be read.

## Acceptance criteria
- [ ] `/v1/admin/product-health/errors` is 401 without a session and 403 for a Collector, and answers the top issues with title, Collectors hit, events, last seen and a Sentry link.
- [ ] With no token, or Sentry failing, it answers `connected: false` or `readable: false`, never an empty list as if all were well.
- [ ] Admin's Product health place lists them on the shared data table, each row opening Sentry, and says when Sentry is not connected or cannot be read.
- [ ] No key reaches Admin; reading writes no audit record.
- [ ] Follows `.scratch/product-monitoring/spec.md`, ADR-0078; anything they do not cover is flagged on this ticket, not invented.

## Seams
`/v1/admin/product-health` over HTTP with a fake Sentry read adapter; Admin behaviour tests against a fake API.

## Notes
- Product health joins the rail under System (places.ts).
