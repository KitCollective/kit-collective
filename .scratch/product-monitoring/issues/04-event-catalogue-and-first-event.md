# 04 · The Event catalogue exists, and a saved jersey is the first Product event

Status: draft
Milestone: 2. Product events, with consent
Blocked by: none
write-scope: packages/domain/src/**, apps/api/src/**, apps/api/tests/**, apps/api/package.json, pnpm-lock.yaml, .scratch/product-monitoring/**
Stories: 16, 18, 22, 23, 24, 25

## What to build
The **Event catalogue** in the domain package (each event's name, closed properties and the product question it answers) and a **Product events** adapter in Nest (PostHog's server SDK, or a recording fake). One `record(userId, event)` checks the stored Analyse consent, the role and Test Collector status, and sends nothing without a yes, for Staff or for a Test Collector. A Save sends `jersey_saved` after it commits.

## Acceptance criteria
- [ ] The catalogue names every event and its properties; the type checker refuses an event or property outside it, and a test asserts each event names its product question.
- [ ] A Save by a Collector whose Analyse consent is yes records `jersey_saved` with the jersey id, photo count and whether Vision was accepted; nothing else.
- [ ] The same Save with consent no or unanswered records nothing.
- [ ] Staff and Test Collectors record nothing, whatever their consent.
- [ ] A failed Save records nothing; a PostHog failure never fails the Save.
- [ ] With no PostHog key the adapter records nothing.
- [ ] Follows `.scratch/product-monitoring/spec.md`, ADR-0078; anything they do not cover is flagged on this ticket, not invented.

## Seams
Save over HTTP against a real Postgres with the recording Product events adapter.

## Notes
- PostHog EU Cloud (`eu.i.posthog.com`); separate projects per lane.
