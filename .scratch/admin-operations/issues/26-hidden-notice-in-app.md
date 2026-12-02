# 26 · The owner sees a notice on a jersey Staff hid

Status: draft
Blocked by: 25
write-scope: packages/api-contract/src/**, apps/api/src/collection/**, apps/api/tests/**, apps/mobile/src/**, apps/mobile/app/**, .scratch/admin-operations/**
Stories: 40

## What to build
The owner's own reads of a UserJersey carry `hiddenByStaff: true` when Staff hid it, and the app shows a notice on that jersey in the Collection and on its detail.

## Acceptance criteria
- [ ] The owner still sees the jersey in their own Collection.
- [ ] The jersey shows a notice that it is not shown to other Collectors and how to reach support. The text is in the locale files (ADR-0072), Danish and English.
- [ ] Changing Jersey visibility on a hidden jersey does not show it to others; the notice says so.
- [ ] No other Collector's read carries the flag.

## Seams
HTTP for the flag; the app screen with the existing app test setup.

## Notes
- The notice's look is a design-system gap for the app; flag it.
