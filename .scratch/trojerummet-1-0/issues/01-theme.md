# 01 · The Trøjerummet theme object

Status: in-progress
Blocked by: none
write-scope: apps/mobile/src/kit-theme/**, apps/mobile/app/_layout.tsx, apps/mobile/package.json, pnpm-lock.yaml, apps/mobile/app.config.*, scripts/check-mobile-design-tokens.mjs

## What to build
One typed, serialisable `Theme` (colour, type, space, size, radius, elevation, motion, haptic) for light and dark, with the values of the design system revision, and a provider with a `useKitTheme()` hook that follows appearance and reduce motion. Add `expo-haptics` and a small haptic helper driven by theme tokens.

## Acceptance criteria
- [ ] Every token in the revision's token tables exists in both modes; colours are named semantically only.
- [ ] Primitive values are reachable only inside the theme module.
- [ ] `useKitTheme()` follows System, Light and Dark without a restart.
- [ ] With reduce motion on, the resolved motion tokens carry no translation, scale or overshoot.
- [ ] The theme survives a JSON round trip unchanged.
- [ ] Existing screens look exactly as before.
- [ ] The token check allows the new theme module and nothing else new.
- [ ] A development build with the haptics dependency runs on a device or simulator.

## State 2026-11-28

Built. Tests, typecheck, lint, format and token check pass. **Not done**: the development build on a device or simulator. It stopped with "No space left on device"; run `npx expo run:ios` once the disk has room (CocoaPods needs `LANG=en_US.UTF-8`).

## State 2026-11-29

Built and launched on the iOS 27 simulator after the scene life cycle fix. Light and Dark followed the system without a restart. **Not verified**: haptics (a simulator cannot play them), reduce motion on screen, the in-app appearance setting, and whether every existing screen looks as before (only the welcome screen was opened).
