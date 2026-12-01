# 08 · Session expiry, real sign out, readable errors

Status: draft
Blocked by: none
write-scope: apps/admin/package.json, pnpm-lock.yaml, apps/admin/src/api/**, apps/admin/src/auth/**, apps/admin/src/App.tsx, apps/admin/src/components/authenticated-image-cache*, apps/admin/src/components/AdminShell.tsx, apps/admin/src/pages/**
Stories: 11, 12, 13, 19

## What to build
A 401 on a signed-in call returns to the login card with a Banner. Sign out calls the server and clears cached images and club-season data. Errors show the message.

## Acceptance criteria
- [ ] A 401 from any signed-in request clears the session once and shows login with a Banner; a wrong password on login does not.
- [ ] Sign out revokes the Bearer on the server; a failing call still signs out locally.
- [ ] Image blobs and the club-season cache are empty after sign out and after a forced sign out.
- [ ] An error body with `message` shows that message; anything else shows a plain sentence with the status, never raw JSON.
- [ ] The two page-local error helpers are gone.

## Seams
Behaviour tests of the API client and AuthProvider with a fake fetch. This adds a DOM test environment to the admin package, so `pnpm-lock.yaml` and its package.json are in scope.
