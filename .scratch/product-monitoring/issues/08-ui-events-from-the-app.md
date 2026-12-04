# 08 · Activation, Vision, collection, search, paywall and notifications send their events

Status: draft
Milestone: 2. Product events, with consent
Blocked by: 05
write-scope: packages/domain/src/**, apps/mobile/src/**, apps/mobile/app/**, apps/mobile/tests/**, .scratch/product-monitoring/**
Stories: 27, 29, 30, 31, 32, 35, 36, 37

## What to build
The rest of the UI events from the app: sign-in method, first session done, time to first jersey and jersey #2 under 45 seconds; Vision suggestion shown, accepted, corrected or refused per field, the time to it and no suggestion; collection opened, filters and sides, detail opened, visibility changed; search, a click after it, catalog pages and a search that found nothing (its term length band and kind, never the term for a person); paywall shown and from where; push allowed, opened per kind, turned off per kind, and a mail link opened.

## Acceptance criteria
- [ ] Each of these sends its catalogue event once, only after a yes, with only the catalogue's properties.
- [ ] A search with no result sends the searched term only when it names a catalog thing (club, team, competition, player), never a handle.
- [ ] Vision per-field outcomes are sent for club, season and kit type.
- [ ] Retention (day 1, 7, 30) and active days come from PostHog's own sessions; nothing extra is sent for them.
- [ ] Follows `.scratch/product-monitoring/spec.md`, ADR-0078; anything they do not cover is flagged on this ticket, not invented.

## Seams
The app's screens and hooks with the fake PostHog client.

## Notes
- Search terms are catalog words, not personal data; a term that matches a handle is dropped.
