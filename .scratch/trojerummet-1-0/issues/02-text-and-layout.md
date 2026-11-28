# 02 · Fonts, Text and layout primitives

Status: ready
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
