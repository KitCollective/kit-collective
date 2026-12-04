# 03 · Error data follows the account, and production errors reach Nicklas

Status: draft
Milestone: 1. Errors are reported
Blocked by: 01, 02
write-scope: apps/api/src/**, apps/api/tests/**, .scratch/product-monitoring/**
Stories: 10, 11, 14, 15

## What to build
Deleting an account also asks Sentry to drop the data tied to the Collector's id, retried and never blocking the deletion. Sentry e-mails Nicklas on a new or regressed production issue, and only for production. The privacy policy's Sentry section is drafted in Danish for Nicklas.

## Acceptance criteria
- [ ] Account deletion calls the Error reports adapter's delete for the user id after the deletion commits; a failure is retried and the deletion still succeeds.
- [ ] An alert rule e-mails Nicklas on a new or regressed issue in production, and none in development or staging (set up by Nicklas in Sentry; the ticket writes the exact steps).
- [ ] A Danish draft of the privacy policy's Sentry section (what, why, the legal basis, the EU processor, how long) is written for Nicklas to approve.
- [ ] Follows `.scratch/product-monitoring/spec.md`, ADR-0078; anything they do not cover is flagged on this ticket, not invented.

## Seams
`DELETE` of an account over HTTP with the recording adapter; the alert steps as a short checklist.

## Notes
- The privacy policy is not published yet (the app's link is empty). Publishing it is Nicklas's step; the draft goes in `.scratch/product-monitoring/privacy-policy-sections.md`.
