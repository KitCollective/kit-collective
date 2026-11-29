# 32 · Notification switches that work

Status: ready
Milestone: 6 · Profil og privatliv
Blocked by: 26, 29, 31
write-scope: apps/mobile/app/(tabs)/profile/**, apps/api/src/notify/**, packages/db/**, packages/api-contract/src/identity/**

## Boards (Paper page 20)
- Profil · Valgt · Notifikationer
- Profil · Notifikationer · Push slået fra

## What to build
`NotificationRow` per topic with Push and Mail. Split bids from messages for mail, add favourite opened. Account mails, taken down, trial ending and Plus expired are always sent.

## Acceptance criteria
- [ ] Each switch gates a real send.
- [ ] System push turned off is shown.
- [ ] News mail is opt-in.
- [ ] Migration keeps each Collector's current choices.
