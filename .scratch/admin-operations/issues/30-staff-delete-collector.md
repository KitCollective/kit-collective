# 30 · Staff can delete a Collector on request

Status: draft
Blocked by: none
write-scope: packages/domain/src/**, packages/api-contract/src/admin/**, apps/api/src/identity/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
Stories: 45, 47

## What to build
`DELETE /v1/admin/collectors/:userId` with a reason calls the same delete the Collector runs from the app (`DELETE /v1/identity/me`). No second implementation.

## Acceptance criteria
- [ ] The effect is the same as a self-delete: the same rows and objects go, and the same mails go out.
- [ ] A `user.deleted` audit record with the reason is written by the Staff actor and stays after the User is gone (no foreign key, ticket 14).
- [ ] Deleting yourself through this route, or the last Staff account, is refused with the existing codes; the count and the delete hold one lock.
- [ ] The self-delete in the app refuses the last Staff account too, since it is the same function.
- [ ] Admin: Delete on the Collector drill, a Sheet that names the handle, needs a reason, and says it cannot be undone; afterwards Admin goes to the Collectors list.

## Seams
HTTP against a real Postgres, comparing what a self-delete and a Staff delete leave behind.

## Notes
- If self-delete is not one transaction today, the audit record is written in the step that removes the User row, and the PR says what can be left half-done.
