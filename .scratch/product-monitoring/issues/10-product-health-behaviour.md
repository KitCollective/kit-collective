# 10 · Product health shows drop-off per step and searches that found nothing

Status: draft
Milestone: 3. Product health in Admin
Blocked by: 09, 05, 08
write-scope: packages/api-contract/src/admin/**, apps/api/src/**, apps/api/tests/**, apps/admin/src/**, .scratch/product-monitoring/**
Stories: 45, 46, 47, 48

## What to build
The Product health module reads from PostHog's query API: the add-a-jersey funnel per step over 7, 30 or 90 days, and the searches that found nothing, most frequent first. Admin shows them on Product health with a Segmented control for the period, each linking to PostHog, and a clear state when PostHog is not connected.

## Acceptance criteria
- [ ] `/v1/admin/product-health/behaviour?days=7|30|90` answers each step's count and drop-off and the top searches with no result; a bad period is 400.
- [ ] With no key or PostHog failing it says so, never zeros.
- [ ] Admin shows the funnel as a table (one chart at most, ink only) and the searches as a table, each linking to PostHog.
- [ ] Counts PostHog does not own (jerseys, bids, plans) are not shown here.
- [ ] Follows `.scratch/product-monitoring/spec.md`, ADR-0078; anything they do not cover is flagged on this ticket, not invented.

## Seams
`/v1/admin/product-health` over HTTP with a fake PostHog read adapter; Admin behaviour tests against a fake API.

## Notes
- A chart follows the Admin 2.0 lock; if the lock has not locked charts yet (Admin Milestone 5), show tables and flag the chart.
