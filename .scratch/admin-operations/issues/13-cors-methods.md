# 13 · Admin can save and delete from a browser

Status: merged on development 2026-12-02
Blocked by: none
write-scope: apps/api/src/main.ts, apps/api/src/config/**
Stories: none (found 2026-12-01 while proving 01)

## What to build
The API's preflight answer allows the methods its routes use. Today it answers `GET,HEAD,POST` (the plugin's default; `enableCors` sets no `methods`), so a browser blocks every PATCH, PUT and DELETE: role change, Comp, the Offer and Take-down. HTTP tests pass because `inject` skips the preflight, and tests build their app without `main.ts`.

## Acceptance criteria
- [x] A preflight from an allowed origin for PATCH, PUT and DELETE names that method.
- [x] A disallowed origin is still refused.
- [x] The test runs the same CORS options `main.ts` uses.
- [x] Comp, role change, Offer and Take-down are saved from Admin in a browser.

## Seams
The CORS options as one exported value, exercised by a preflight through Fastify.

## State 2026-12-01

Built. Test: `cors-preflight.test.ts`. Seen in a browser against a local API: Comp, role change, Offer and Take-down all reached the database. Not checked on staging or production, where a proxy may answer the preflight itself.
