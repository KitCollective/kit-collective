# 07 · Bids, Conversations, plans, reports, blocks, wishes and Matches are Product events

Status: draft
Milestone: 2. Product events, with consent
Blocked by: 04
write-scope: packages/domain/src/**, apps/api/src/**, apps/api/tests/**, .scratch/product-monitoring/**
Stories: 25, 33, 34, 35, 38

## What to build
The rest of the business events from Nest, each where the domain already acts and after it commits: a bid sent (as an amount band), answered (accepted, declined, expired, with the time to answer), a Conversation started, a message sent (as a count), a trial started, a plan bought (month or year), a lapse, a renewal, a report filed (its reason), a Collector blocked, a wish added and a Match found.

## Acceptance criteria
- [ ] Each of these actions, by a Collector with consent yes, records its catalogue event once with only the catalogue's properties.
- [ ] A bid's amount is sent as a band, never the amount; a message as a count, never its text.
- [ ] Without consent, for Staff or a Test Collector, none is recorded.
- [ ] A refused or failed action records nothing.
- [ ] Follows `.scratch/product-monitoring/spec.md`, ADR-0078; anything they do not cover is flagged on this ticket, not invented.

## Seams
Each action over HTTP with the recording Product events adapter.

## Notes
- Plan events come from the store notifications where they exist; a lapse found when the app opens records then.
