# 08 · Session expiry, real sign out, readable errors

Status: merged on development 2026-12-02
Blocked by: none
write-scope: apps/admin/package.json, pnpm-lock.yaml, apps/admin/src/api/**, apps/admin/src/auth/**, apps/admin/src/App.tsx, apps/admin/src/components/authenticated-image-cache*, apps/admin/src/components/AdminShell.tsx, apps/admin/src/pages/**
Stories: 11, 12, 13, 19

## What to build
A 401 on a signed-in call returns to the login card with a Banner. Sign out calls the server and clears cached images and club-season data. Errors show the message.

## Acceptance criteria
- [x] A 401 from any signed-in request clears the session once and shows login with a Banner; a wrong password on login does not.
- [x] Sign out revokes the Bearer on the server; a failing call still signs out locally.
- [x] Image blobs and the club-season cache are empty after sign out and after a forced sign out.
- [x] An error body with `message` shows that message; anything else shows a plain sentence with the status, never raw JSON.
- [x] The two page-local error helpers are gone.

## Seams
Behaviour tests of the API client and AuthProvider with a fake fetch. This adds a DOM test environment to the admin package, so `pnpm-lock.yaml` and its package.json are in scope.

## State 2026-12-01

Built. Tests: `session.test.tsx`, `client.test.ts`, `auth-throttle-banner.test.ts`. Seen in Admin against a local API: a session ended on the server returns to login with the Banner and back to the same page after signing in; after Sign out the old Bearer answers 401; a missing Collector shows "User not found". The Banner sentence "Your session has ended. Sign in again." is not in the design lock. Not covered: a network failure still shows the browser's own text ("Failed to fetch"), and a Fetch kits answer that lands after Sign out can put one club season (master data) back in the cache.
