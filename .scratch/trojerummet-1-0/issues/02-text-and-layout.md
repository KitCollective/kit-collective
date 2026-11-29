# 02 · Fonts, Text and layout primitives

Status: in-progress
Blocked by: 01
write-scope: apps/mobile/src/ui/**, apps/mobile/src/theme/brand-fonts*, apps/mobile/app/_layout.tsx

## What to build
Load Saira Extra Condensed 600 and 800, Archivo 800 and IBM Plex Sans 600. Build `Text` (type roles from the revision) and `Screen`, `Stack`, `Inline`, `Inset`, `Divider`, each with a pure style recipe.

## Acceptance criteria
- [ ] `Text` takes a role and a semantic colour name; no style prop.
- [ ] Layout primitives take spacing by token name only.
- [ ] Each recipe has tests in light and dark.
- [ ] A failed font load falls back to a readable system face.
- [ ] Text grows with Dynamic Type without clipping.

## State 2026-11-28

Built; tests, typecheck, lint, format and design checks pass. The new faces load through `brand-fonts-kit.ts`. **Not verified**: the faces on screen, the system fallback and Dynamic Type; these need a device or simulator (disk was full).

## State 2026-11-29

Seen on the iOS 27 simulator with a temporary preview screen: all faces load, Æ Ø Å are whole, and text grows at an accessibility size without clipping. Fixed on the way: Saira was cut at the top and sat high in its line. **Not verified**: the system fallback when a font fails.
