# 01 · The Trøjerummet theme object

Status: ready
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
