# 27 · Staff can suspend a Collector and lift it

Status: merged on development 2026-12-04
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

## State 2026-12-02

Built on 26 (#601), so it carries 21 to 26 until they merge.

Migration 0074 adds `user.suspended_at`, `suspended_by` (no foreign key) and `suspended_reason`, set and cleared together. The reason is also on the audit record.

Staff: `POST /v1/admin/collectors/:userId/suspend` and `…/lift` with `{ reason }` (`AdminCollectionService.setSuspended`). One transaction locks every Staff row, refuses `SELF_SUSPEND` and `LAST_ADMIN_SUSPEND` (the last Staff account that is not suspended), updates only a User in the other state (else 409, or 404 for no User), and on suspend deletes every Auth session, adds a `staff_revoke` Auth event and writes `user.suspended` with `sessionsEnded`; lift writes `user.suspension_lifted`. Both answer the Collector drill, which now has `suspended: { at, by, reason }` or null. The report drill's reported Collector has the same field.

The codes are new rather than the "existing codes" the criteria name: `SELF_DEMOTE` and `LAST_ADMIN_DEMOTE` say demote. They sit in the same `IDENTITY_ROLE_ERROR_CODES` and answer 409 the same way. Ticket 30's delete guard (on its own branch) counts every Staff row; once both are merged, it should count only Staff that are not suspended, as this guard does. The demote guard needs no change: the acting Staff is never suspended and cannot demote themselves.

Sign-in: every route that makes a session goes through `createSessionToken`, which now refuses a suspended User with 403 `{ code: "ACCOUNT_SUSPENDED", message }` (`identityAccountSuspendedErrorSchema`): password, sign-in code, social (before the e-mail is marked verified or the provider linked). E-mail verification and password reset complete refuse the same way after the link is used, and change nothing. A wrong password still answers as a wrong password. The session guard answers 401 with the same code for a suspended User, so a session made during the suspend ends at its next call; Admin goes through the same guard.

Admin: `SuspendCollector` on the Collector drill and the report drill: "Suspend" or "Lift suspension" through a Sheet with a reason, and "Suspended by <Staff>, <when>: <reason>". Suspend is disabled on your own drill. The Audit table names both actions.

Not covered: what other Collectors see, Bids, mail and push (28); the app's message (29), which shows its generic error until then.

Tests: `suspend-collector.test.ts` (15, each sign-in route with a suspended User; the last-Staff rule with two Staff suspending each other while the test holds the Staff rows, so both wait at the lock), `collector-suspend.test.tsx`, and the report drill in `report-drill.test.tsx`. 13 API and 4 Admin mutations, all caught.
