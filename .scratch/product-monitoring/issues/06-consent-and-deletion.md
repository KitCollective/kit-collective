# 06 · Withdrawing consent and deleting an account delete the PostHog person; the consent says what it means

Status: draft
Milestone: 2. Product events, with consent
Blocked by: 04
write-scope: apps/api/src/**, apps/api/tests/**, apps/mobile/src/locales/**, apps/mobile/src/first-session/**, apps/mobile/app/(tabs)/profile/**, apps/mobile/tests/**, .scratch/product-monitoring/**
Stories: 17, 19, 39, 40, 41

## What to build
A change of Analyse to no asks PostHog to delete the person; account deletion does the same, retried and never blocking. The Analyse helper text says what is sent, to whom and where, in the first session and in Data og samtykke. The privacy policy's PostHog section is drafted in Danish. PostHog keeps events 12 months.

## Acceptance criteria
- [ ] Changing Analyse to no through the consent endpoint deletes the PostHog person; a failure is retried and the consent change still succeeds.
- [ ] Account deletion deletes the PostHog person after the deletion commits, retried, never blocking.
- [ ] The Analyse helper text in the first session and in Data og samtykke names how the app is used, the account link, PostHog and the EU (Danish copy approved by Nicklas before merge; English beside it).
- [ ] A Danish draft of the privacy policy's PostHog section (what, why, consent, the EU processor, 12 months, by request through "Skriv til os") is written for Nicklas.
- [ ] PostHog's retention is set to 12 months (a step for Nicklas in PostHog; the ticket writes it).
- [ ] Follows `.scratch/product-monitoring/spec.md`, ADR-0078; anything they do not cover is flagged on this ticket, not invented.

## Seams
The consent endpoint and account deletion over HTTP with the recording adapter; the copy in the app's locale tests.

## Notes
- The draft goes in `.scratch/product-monitoring/privacy-policy-sections.md` beside Sentry's.
