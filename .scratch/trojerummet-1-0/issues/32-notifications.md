# 32 · Notification switches that work

Status: landed on development (wording and the missing master switch approved 2026-11-30; the screen is not seen on a device)
Milestone: 6 · Profil og privatliv
Blocked by: 26, 29, 31
write-scope: apps/mobile/app/(tabs)/profile/**, apps/api/src/notify/**, packages/db/**, packages/api-contract/src/identity/**

## Boards (Paper page 20)
- Profil · Valgt · Notifikationer
- Profil · Notifikationer · Push slået fra

## What to build
`NotificationRow` per topic with Push and Mail. Split bids from messages for mail, add favourite opened. Account mails, taken down, trial ending and Plus expired are always sent.

## Acceptance criteria
- [x] Each switch gates a real send.
- [x] System push turned off is shown.
- [x] News mail is opt-in.
- [x] Migration keeps each Collector's current choices.

## Notes
- Nyheder og tips is stored and opt-in, but no news mail exists yet, so that one switch has no send to gate.
