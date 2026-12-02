# 12 · A build without an API address fails

Status: merged on development 2026-12-02
Blocked by: none
write-scope: apps/admin/vite.config.ts, apps/admin/src/api/client.ts, apps/admin/.env.example, .github/workflows/**
Stories: 24

## What to build
A production build of Admin SPA without `VITE_API_BASE_URL` fails. Development keeps the local default.

## Acceptance criteria
- [x] `vite build` without the variable exits non-zero and names it.
- [x] `vite` in development still defaults to the local API.
- [x] Every workflow that builds Admin sets the variable.

## Seams
The build command itself.

## State 2026-12-01

Built. `vite build` refuses a `VITE_API_BASE_URL` that is missing, empty, or not an http or https address, and the error names the variable. `vite` in development does not check it, and `src/api/client.ts` keeps its local default for that case.

CI builds Admin in three places: `static` and `warm-cache` build the whole repository, and `apps` builds the selected packages, all through Turbo. The workflow sets a local /v1 address once for all of them, since CI only checks that Admin builds. The first PR set it on `apps` only and `static` failed. Turbo passes `VITE_*` variables to the build on its own and puts them in the cache key, so a build for another address is not served from the cache.

No workflow deploys Admin. Where Admin is built for staging and production is not in this repository, so whether that build sets the variable is not verified: if it does not, that build now fails instead of calling 127.0.0.1.

Test in `src/build-api-address.test.ts`, which runs `vite build` itself.
