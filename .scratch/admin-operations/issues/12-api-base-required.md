# 12 · A build without an API address fails

Status: draft
Blocked by: none
write-scope: apps/admin/vite.config.ts, apps/admin/src/api/client.ts, apps/admin/.env.example, .github/workflows/**
Stories: 24

## What to build
A production build of Admin SPA without `VITE_API_BASE_URL` fails. Development keeps the local default.

## Acceptance criteria
- [ ] `vite build` without the variable exits non-zero and names it.
- [ ] `vite` in development still defaults to the local API.
- [ ] Every workflow that builds Admin sets the variable.

## Seams
The build command itself.
