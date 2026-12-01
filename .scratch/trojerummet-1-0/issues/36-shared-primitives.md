# 36 · The shared primitives the other places need

Status: landed on development
Blocked by: 06
write-scope: apps/mobile/src/ui/**, apps/mobile/src/kit-theme/**, apps/mobile/src/components/toast-config.tsx, apps/mobile/tests/kit-*.test.ts, docs/design-system.md

Run this before the parallel lanes (07 onwards): it keeps them out of `apps/mobile/src/ui` at the same time.

## What to build
The primitives in docs/design-system.md, Trøjerummet 4, that tickets 01–03 left out: `Switch`, `SegmentedControl`, `TextTabs`, `TextField`, `AmountField`, `CodeField`, `ListRow`, the drill `ScreenHeader`, `Sheet`, `Banner`, `Toast`, `Avatar`, `ProgressBar`. Domain components stay with their own tickets.

## Boards (Paper page 20)
Profil · Indstillinger, Profil · Brugernavn-ark, Profil · Log ud-ark, 08 Send bud, Første gang · Kode, Egen trøje · Åben for bud, System · Samling · Offline-banner.

## Acceptance criteria
- [x] Each component is a pure recipe plus a component; it takes no raw colour, number or `style`.
- [x] Every control is at least 44 pt and has an accessible name with its value and state.
- [x] Copy comes from props; no component holds Danish text.
- [x] Reduced motion keeps opacity only.
- [x] Seen in light and dark on a simulator.

## State 2026-11-29

Seen on the iOS 27 simulator with a temporary preview screen, in light and dark. Fixed on the way: the code field showed its hidden digits through the first cell, and the amount's unit stood far from a short amount.

- **Not verified**: dragging the sheet, the sliding underline and switch motion, haptics, Dynamic Type at large sizes, VoiceOver, Android.
- The new toast types are `kitNeutral` and `kitError`; no screen shows them yet.
