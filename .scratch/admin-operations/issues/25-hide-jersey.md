# 25 · Staff can hide a jersey and restore it

Status: draft
Blocked by: 21, ADR-0074 accepted
write-scope: packages/db/**, packages/domain/src/**, packages/api-contract/src/**, apps/api/src/collection/**, apps/api/src/match/**, apps/api/src/identity/identity.service.ts, apps/api/src/moderation/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, CONTEXT.md, .scratch/admin-operations/**
Stories: 39

## What to build
**Hidden by Staff** on UserJersey (ADR-0074): a time and the Staff who set it, separate from the owner's Jersey visibility. Hide and restore routes, both audited with a reason. Every read that leaves out a Private UserJersey for other Collectors also leaves out a hidden one.

## Acceptance criteria
- [ ] `POST /v1/admin/collectors/:userId/jerseys/:jerseyId/hide` with a reason hides; `…/restore` with a reason restores. Each writes `user_jersey.hidden` or `user_jersey.restored` with the reason, in the same transaction.
- [ ] Hiding a hidden jersey or restoring a visible one is 409.
- [ ] For another Collector a hidden jersey is gone everywhere a Private one is: Search, Peer profile, UserJersey detail, Wishlist match, and a new Bid on it is refused. Each read is asserted through a Collector route.
- [ ] The owner's Jersey visibility does not change when Staff hides or restores.
- [ ] Admin: Hide and Restore on the Collector jersey drill and on the report drill (23 if built), each through a Sheet with a reason; the drill shows "Hidden by Staff" with who and when.

## Seams
HTTP against a real Postgres: one Staff User, the owner, and a second Collector who reads.

## Notes
- The spec counts 19 reads of `userJersey.private` in collection and match. The work starts by listing every one in the PR; a missed one shows hidden content.
- Open Bids on a hidden jersey stay as they are; the ADR does not decline them. Say so if a test shows that is wrong.
