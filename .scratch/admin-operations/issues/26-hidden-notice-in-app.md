# 26 · The owner sees a notice on a jersey Staff hid

Status: merged on development 2026-12-04
Blocked by: 25
write-scope: packages/api-contract/src/**, apps/api/src/collection/**, apps/api/tests/**, apps/mobile/src/**, apps/mobile/app/**, .scratch/admin-operations/**
Stories: 40

## What to build
The owner's own reads of a UserJersey carry `hiddenByStaff: true` when Staff hid it, and the app shows a notice on that jersey in the Collection and on its detail.

## Acceptance criteria
- [x] The owner still sees the jersey in their own Collection.
- [x] The jersey shows a notice that it is not shown to other Collectors and how to reach support. The text is in the locale files (ADR-0072), Danish and English.
- [x] Changing Jersey visibility on a hidden jersey does not show it to others; the notice says so.
- [x] No other Collector's read carries the flag.

## Seams
HTTP for the flag; the app screen with the existing app test setup.

## Notes
- The notice's look is a design-system gap for the app; flag it.

## State 2026-12-02

Built on 25.

API: the owner's own `GET /v1/collection/jerseys` carries `hiddenByStaff: true | false` on each jersey; no other Collector's read carries the key. Changing Jersey visibility on a hidden jersey does not show it to others (25 already filters on `hidden_at`, apart from `private`); tested through all three steps.

App, with no new component:
- Samling: a hidden jersey's tile shows the lock a Private one has, since others cannot see it either way.
- Jersey detail: the existing neutral Banner with "Skjult af KitCollective" and "Andre samlere kan ikke se trøjen, uanset hvad du vælger under Synlighed. Skriv til os under Hjælp og kontakt, hvis du har spørgsmål." English in `en/`.

Both texts are proposals for Nicklas to approve; they are marked so in the locale files. The notice's look is the Banner as locked; a stronger look for this state is a design-system gap, not drawn here.

Not covered: the screens are not rendered in tests; the choices are in `collection-view-model` and `jersey-detail-view-model`, which the tests reach. Not seen on a device.

Tests in `hide-jersey.test.ts` (two more), `collection-view-model.test.ts` and `jersey-detail-view-model.test.ts`.
