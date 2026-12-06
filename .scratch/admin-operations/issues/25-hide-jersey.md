# 25 · Staff can hide a jersey and restore it

Status: merged on development 2026-12-04
Blocked by: 21; ADR-0074 accepted 2026-12-02
write-scope: packages/db/**, packages/domain/src/**, packages/api-contract/src/**, apps/api/src/collection/**, apps/api/src/match/**, apps/api/src/identity/identity.service.ts, apps/api/src/moderation/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, CONTEXT.md, .scratch/admin-operations/**
Stories: 39

## What to build
**Hidden by Staff** on UserJersey (ADR-0074): a time and the Staff who set it, separate from the owner's Jersey visibility. Hide and restore routes, both audited with a reason. Every read that leaves out a Private UserJersey for other Collectors also leaves out a hidden one.

## Acceptance criteria
- [x] `POST /v1/admin/collectors/:userId/jerseys/:jerseyId/hide` with a reason hides; `…/restore` with a reason restores. Each writes `user_jersey.hidden` or `user_jersey.restored` with the reason, in the same transaction.
- [x] Hiding a hidden jersey or restoring a visible one is 409.
- [x] For another Collector a hidden jersey is gone everywhere a Private one is: Search, Peer profile, UserJersey detail, Wishlist match, and a new Bid on it is refused. Each read is asserted through a Collector route.
- [x] The owner's Jersey visibility does not change when Staff hides or restores.
- [x] Admin: Hide and Restore on the Collector jersey drill and on the report drill (23 if built), each through a Sheet with a reason; the drill shows "Hidden by Staff" with who and when.

## Seams
HTTP against a real Postgres: one Staff User, the owner, and a second Collector who reads.

## Notes
- The spec counts 19 reads of `userJersey.private` in collection and match. The work starts by listing every one in the PR; a missed one shows hidden content.
- Open Bids on a hidden jersey stay as they are; the ADR does not decline them. Say so if a test shows that is wrong.

## State 2026-12-02

Built on 22 (#597). ADR-0074 is accepted (Nicklas, 2026-12-02); `CONTEXT.md` no longer calls Hidden by Staff "not built".

Migration 0073 adds `user_jersey.hidden_at` and `hidden_by` (no foreign key), set and cleared together. The reason is in the audit log, not on the row.

One rule: `visibleToOthers()` (SQL) and `isVisibleToOthers(row)` in `apps/api/src/collection/visible-to-others.ts` mean "not Private and not Hidden by Staff". They replace `private = false` in all 20 reads for someone other than the owner:

- collection: Search (jerseys, home, club and the other catalog drills, suggestions), the showcase and its photos, Peer profile jerseys and count, the jersey detail and the owner's count on it, photos, Favorites, message jersey cards and starting a message about a jersey, and the Favorit push when a jersey opens;
- match: stored Matches, and the save-match job's candidate rule (its `private` now means "not for others");
- the report drill's visible jerseys (23) and the jersey a report may name (22).

`sendBid` checked neither Private nor hidden: it relied on bidding being off for Private, and a hidden jersey can still have bidding on. It now answers 404 for a hidden jersey; a Private one keeps its 400. The owner's own reads are untouched, so the owner still sees the jersey.

Staff: `POST /v1/admin/collectors/:userId/jerseys/:jerseyId/hide` and `…/restore` with `{ reason }`. The update only matches a jersey in the other state, so a second hide or restore is 409; `user_jersey.hidden` or `user_jersey.restored` (target type `user_jersey`, hidden before and after, the reason) is written in the same transaction. The jersey drill answers `hiddenByStaff: { at, by }` or null.

Admin: Hide or Restore on the Collector jersey drill, through a Sheet with a reason; the drill shows "Hidden by Staff: <Staff>, <when>. Other collectors do not see it." The Audit table names both actions and the Jersey target (no link: the record does not name the owner).

Not covered: Hide and Restore are not on the report drill yet; the drill links to the jersey drill, where they are. Open Bids on a hidden jersey stay as they are, as the ADR says. The owner's notice is ticket 26.

Tests in `hide-jersey.test.ts` (21, each read through a Collector or Staff route, before and after) and `jersey-hide.test.tsx`. Each of the 20 reads was mutated back to `private = false` one at a time, and a test failed for each. Checked in a browser against the real API: hiding from the drill showed who and when, and another Collector got 404 on the jersey. Migrations 0070 to 0073 run twice on a copy of development.
