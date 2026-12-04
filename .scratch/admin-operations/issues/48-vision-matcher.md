# 48 · Vision Matcher says why a suggestion missed, in plain words

Status: draft
Blocked by: 42, 43
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**, apps/api/src/vision/**, packages/domain/src/**
Stories: 100, 101, 102, 103

## What to build
One Vision Matcher place with two Segmented views. Saves: a ranked count of why suggestions missed over the last 30 days, then one row per Save with what was saved, what was suggested (wrong fields struck through), fields right out of three and the outcome in plain words. Proposals: Vision improve with how many Saves each was seen in; Apply and Dismiss only while open; an applied alias shows on the team's page.

## Acceptance criteria
- [ ] The outcome words are Accepted, Unknown name, Not in catalog, Wrong guess, No suggestion, mapped once from the eval classes in `@kit/domain`; an eval class without a word is a test failure.
- [ ] The miss ranking counts the last 30 days by outcome, most first, as a ranked list (a bar per reason, no chart).
- [ ] Proposals are sorted by Saves seen in; a closed proposal shows no Apply or Dismiss and the API refuses them (409).
- [ ] An alias applied from a proposal appears on that team's page with who applied it, and can be removed there (audited).
- [ ] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
The Vision admin endpoints over HTTP against a real Postgres with Saves of each outcome; Admin behaviour tests against a fake API.

## Notes
- The miss ranking is a ranked list, not a chart: charts are not in the lock (Milestone 5).
