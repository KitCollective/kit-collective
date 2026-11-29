# 36 · The shared primitives the other places need

Status: in-progress
Blocked by: 06
write-scope: apps/mobile/src/ui/**, apps/mobile/src/kit-theme/**, apps/mobile/src/components/toast-config.tsx, apps/mobile/tests/kit-*.test.ts, docs/design-system.md

Run this before the parallel lanes (07 onwards): it keeps them out of `apps/mobile/src/ui` at the same time.

## What to build
The primitives in docs/design-system.md, Trøjerummet 4, that tickets 01–03 left out: `Switch`, `SegmentedControl`, `TextTabs`, `TextField`, `AmountField`, `CodeField`, `ListRow`, the drill `ScreenHeader`, `Sheet`, `Banner`, `Toast`, `Avatar`, `ProgressBar`. Domain components stay with their own tickets.

## Boards (Paper page 20)
Profil · Indstillinger, Profil · Brugernavn-ark, Profil · Log ud-ark, 08 Send bud, Første gang · Kode, Egen trøje · Åben for bud, System · Samling · Offline-banner.

## Acceptance criteria
- [ ] Each component is a pure recipe plus a component; it takes no raw colour, number or `style`.
- [ ] Every control is at least 44 pt and has an accessible name with its value and state.
- [ ] Copy comes from props; no component holds Danish text.
- [ ] Reduced motion keeps opacity only.
- [ ] Seen in light and dark on a simulator.
