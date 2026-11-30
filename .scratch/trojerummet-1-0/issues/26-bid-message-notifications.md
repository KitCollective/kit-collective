# 26 · Mail and push for bids and messages

Status: built (not pushed; wording of flagged gaps awaits approval)
Milestone: 4 · Søg, bud og indbakke
Blocked by: 19
write-scope: apps/api/src/notify/**, apps/api/src/**, packages/api-contract/src/**

## What to build
Only account mails are composed today. Send bid and message mail and push, gated by the Collector's switches.

## Acceptance criteria
- [x] A new bid, an answer and a new message send once.
- [x] Each respects its own mail and push switch.
- [x] Covered at the HTTP contract with a recording mailer.
