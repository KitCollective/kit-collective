# 27 · Staff can suspend a Collector and lift it

Status: draft
Blocked by: 21, ADR-0074 accepted
write-scope: packages/db/**, packages/domain/src/**, packages/api-contract/src/**, apps/api/src/identity/**, apps/api/src/admin/**, apps/api/src/moderation/**, apps/api/tests/**, apps/admin/src/**, CONTEXT.md, .scratch/admin-operations/**
Stories: 41, 42 (sessions), 43, 47

## What to build
**Suspended** on User (ADR-0074): time, reason and the Staff who set it. Suspend and lift routes, both audited. A suspended User cannot sign in and has no live session.

## Acceptance criteria
- [ ] `POST /v1/admin/collectors/:userId/suspend` with a reason suspends; `…/lift` with a reason lifts. Each writes `user.suspended` or `user.suspension_lifted`, and suspend revokes every Auth session in the same transaction (as ticket 17 does).
- [ ] Every route that creates a session refuses a suspended User with a stable code `ACCOUNT_SUSPENDED` and a sentence: password, social, sign-in code, verify and password reset complete.
- [ ] The session guard refuses a suspended User, so a session that slipped through ends at the next call.
- [ ] Suspending yourself or the last Staff account is refused with the existing codes, with the count and the update in one transaction with a lock (as ticket 02).
- [ ] Suspending a suspended User, or lifting one who is not, is 409.
- [ ] Admin: Suspend and Lift on the Collector drill and the report drill, through a Sheet with a reason; the drill shows "Suspended" with who, when and why.

## Seams
HTTP against a real Postgres, with each sign-in route exercised by a suspended User.

## Notes
- What other Collectors see, Bids, mail and push is ticket 28. This ticket only stops the account.
- The app's message on a refused sign-in is ticket 29; until then the app shows its generic error.
