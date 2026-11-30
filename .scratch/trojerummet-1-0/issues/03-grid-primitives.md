# 03 · The primitives Samling needs

Status: in-progress
Blocked by: 02
write-scope: apps/mobile/src/ui/**

## What to build
`Pressable`, `Button`, `IconButton`, `ScreenHeader` (tab variant with count and action), `Crest`, `JerseyPhoto`, `StatusPill`, `Skeleton`, `EmptyState`, `JerseyTile`. Variants and states only as listed in the revision.

## Acceptance criteria
- [ ] Each component has a pure recipe `(theme, variant, state)` with tests in both modes.
- [ ] Press feedback uses the theme's press scale; reduce motion removes it.
- [ ] Hit targets are at least 44 by 44.
- [ ] `Crest` shows a text fallback without a mark, and a light plate in dark when asked.
- [ ] `JerseyTile` shows photo, crest, club, season and one second line, and an optional attention pill. No price, size or condition.
- [ ] `EmptyState` is left aligned with a real object, never a centred illustration.
- [ ] Accessible names include value and state.
- [ ] No component accepts raw colours, numbers or a style prop.

## State 2026-11-28

Built; recipes tested in both themes; typecheck, lint, format and design checks pass. **Not verified**: how any component looks or moves; needs a device or simulator.

Added to the theme and the design system: `size.rail` (3) and `motion.pulse` (skeleton).

Open before 06: today's tile marks a private jersey with a lock disc. The revision only has the attention pill, so the new `JerseyTile` has no private marker. Decide whether it keeps one.

## State 2026-11-29

Seen on the iOS 27 simulator with a temporary preview screen: buttons, header, pill, crest fallback, skeleton, empty state and tiles. Fixed on the way: a bundled photo showed only its top corner, and the crest letter burst its circle at large text. **Not verified**: press feedback and motion, a real crest mark, Android. **Open**: at accessibility text sizes the tile's club name is cut to a few letters, because the season takes the row; this needs a layout decision.
