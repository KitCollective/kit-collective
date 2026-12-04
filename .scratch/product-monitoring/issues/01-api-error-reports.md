# 01 · The API reports its errors to Sentry, without personal data

Status: draft
Milestone: 1. Errors are reported
Blocked by: none
write-scope: apps/api/src/**, apps/api/tests/**, apps/api/package.json, pnpm-lock.yaml, .github/workflows/**, .scratch/product-monitoring/**
Stories: 1, 3, 4, 5, 6, 7, 8, 12, 13

## What to build
An **Error reports** adapter in Nest (Sentry, or a recording fake chosen by environment, as the mailer is) and a global exception filter that reports unhandled errors and 5xx answers as **Error reports**. A scrubber keeps personal data out; the user is the internal id. Releases carry the version and commit; CI uploads the source maps. Tracing samples 10%.

## Acceptance criteria
- [ ] An unhandled error or a 5xx answer through `/v1` records one Error report with the stack, route, release and environment.
- [ ] An expected 4xx records none.
- [ ] No report carries an e-mail, handle, IP, request body, message text or a header outside an allow-list; the user is the internal id only.
- [ ] The environment is development, staging or production from the lane; the release is the API version and commit.
- [ ] CI uploads the API's source maps to Sentry for the release, with a server-only token; a missing token skips the upload and says so, it never fails the build.
- [ ] With no DSN set the adapter records nothing and the API runs as before.
- [ ] 10% of requests are traced.
- [ ] Follows `.scratch/product-monitoring/spec.md`, ADR-0078; anything they do not cover is flagged on this ticket, not invented.

## Seams
`/v1` over HTTP against a real Postgres with the recording Error reports adapter (prior art: the recording mailer).

## Notes
- Sentry runs in the EU region (`de.sentry.io`).
- The DSN and token go into Coolify and CI by Nicklas; the ticket names them in `.env.example` and the workflow.
