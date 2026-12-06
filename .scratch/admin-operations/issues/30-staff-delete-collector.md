# 30 · Staff can delete a Collector on request

Status: merged on development 2026-12-04
Blocked by: the self-delete fix (#591); built on 21 (#587) for the audit lists
write-scope: packages/domain/src/**, packages/api-contract/src/admin/**, packages/api-contract/src/identity/role.ts, packages/api-contract/src/index.ts, apps/api/src/identity/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
Stories: 45, 47

## What to build
`DELETE /v1/admin/collectors/:userId` with a reason calls the same delete the Collector runs from the app (`DELETE /v1/identity/me`). No second implementation.

## Acceptance criteria
- [x] The effect is the same as a self-delete: the same rows and objects go, and the same mails go out.
- [x] A `user.deleted` audit record with the reason is written by the Staff actor and stays after the User is gone (no foreign key, ticket 14).
- [x] Deleting yourself through this route, or the last Staff account, is refused with the existing codes; the count and the delete hold one lock.
- [x] The self-delete in the app refuses the last Staff account too, since it is the same function.
- [x] Admin: Delete on the Collector drill, a Sheet that names the handle, needs a reason, and says it cannot be undone; afterwards Admin goes to the Collectors list.

## Seams
HTTP against a real Postgres, comparing what a self-delete and a Staff delete leave behind.

## Notes
- If self-delete is not one transaction today, the audit record is written in the step that removes the User row, and the PR says what can be left half-done.

## State 2026-12-02

Built. Found first: the self-delete answered 500 for every Collector who had filed or got a report, blocked or was blocked, saved a wish or had an entitlement row. That fix landed as its own PR (#591): blocks, wishes and the entitlement row go with the account, and reports stay with the ids and no account behind them (decided with Nicklas, migration 0070).

`DELETE /v1/admin/collectors/:userId` with `{ reason }` calls `IdentityService.deleteAccount(userId, { actorId, reason })`, the function `DELETE /v1/identity/me` calls. Inside its one transaction it locks the Staff rows, refuses Staff deleting themselves here (`SELF_DELETE`) and the last Staff account by either route (`LAST_ADMIN_DELETE`), both 409 with the shape of the demote refusals, and writes `user.deleted` with the role before and the reason. A failure of the record or of the delete rolls both back. The account-deleted mail goes to the Collector after the transaction, as on a self-delete.

The self-delete in the app now refuses the last Staff account too; the app shows its generic error for it.

Admin: Delete account on the Collector drill opens a Sheet that names the account by e-mail (the drill has no handle), says it cannot be undone, and needs a reason. After the delete Admin goes to the Collectors list; a refusal keeps the Sheet open with the answer. The Audit table shows "Account deleted" and the target as "Deleted collector".

Not covered: the self-delete removes both sides of a Conversation and does not delete jersey photo objects from the store; both as before. The reads before the transaction (jerseys, Conversations to remove) are not under the lock, as before.

Tests in `admin-staff-delete.test.ts` (one compares what a self-delete and a Staff delete leave behind, and their mails) and `collector-delete.test.tsx`. Checked in a browser against the real API: a reported, blocking Collector with a wish was deleted from the drill; the account, block, wish and sessions were gone, the report stayed as "Deleted collector", and the Audit table had the record with the reason.
