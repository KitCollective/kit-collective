# 52 · Login and reset are the new card and tell a non-Staff account so

Status: draft
Blocked by: 41
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**, apps/api/src/identity/**
Stories: 97, 98, 99

## What to build
The login, reset and verify pages become the lock's 400 px card: lockup, "Sign in to Admin", e-mail, password with "Forgot it?", Sign in, then Google and Facebook.

## Acceptance criteria
- [ ] A Collector without Staff access who signs in is told "This account has no Staff access" and is not let in.
- [ ] A reset request answers the same sentence whether or not the address exists (an API test proves the bodies are equal).
- [ ] One error message above the fields; focus moves to the first field with an error.
- [ ] The Account page moves into the new shell.
- [ ] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
`/v1/identity` reset over HTTP; Admin behaviour tests against a fake API.
