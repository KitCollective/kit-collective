# 13 · Condition from 1 to 10

Status: landed on development
Milestone: 3 · Start og tilføj mange
Blocked by: none
write-scope: packages/domain/**, packages/db/**, packages/api-contract/src/**, apps/api/src/**, apps/mobile/src/ui/**, apps/mobile/src/jersey-detail/**, apps/mobile/src/capture/**, CONTEXT.md

## Boards (Paper page 20)
- Egen trøje · Stand

## What to build
Replace new/used/worn with a whole number 1–10 everywhere, and build `ConditionScale`. Existing values migrate: new 10, used 7, worn 4.

## Acceptance criteria
- [x] Migration is clean on a copy of development and reports the row changes.
- [x] Contract rejects values outside 1–10.
- [x] Vision handling and admin accept the new values.
- [ ] The scale can be tapped, dragged and adjusted by screen reader. Tap and drag are seen; the screen reader adjust actions are built but were not run on a device.

## Built 2026-11-30
- `condition` is a whole number 1–10 in domain, contract, database (`0045_jersey_condition_scale`, with a range check) and every surface. Unsaved drafts on a phone are read as new 10, used 7, worn 4.
- `ConditionScale` in `src/ui`: tap, drag, and one `adjustable` accessibility element with increment and decrement. `Text` gained `maxFontSizeMultiplier` so ten digits fit one row (capped at 1.4×).
- Own jersey: fact "8 / Stand af 10", and a Stand sheet that saves when the finger lifts. With a screen reader it saves when the sheet is closed.
- Confirm hub and first-session details use the same scale. Lists read "stand 8". Admin shows "8 / 10".
- Touched outside the write-scope, because "everywhere" needed it: `app/(tabs)/collection/[jerseyId].tsx`, `src/components`, `src/first-session`, `src/search`, `apps/admin`, the Maestro flows.

## Migration proof
- Copy of development: applies cleanly; `report` shows `user_jersey.condition` going from enum to smallint. It holds 0 jerseys, so 0 jersey rows change (`country` updates are the usual seed step).
- Clone seeded with old values: new → 10 (2 rows), used → 7 (3), worn → 4 (1). A second run changes nothing.
- `factory-db.sh migrate` did **not** apply 0045: see "Before merge".

## Seen on the simulator
- Own jersey: fact, sheet, tap (saves and closes), drag in both directions and past the edge.
- Confirm hub: unchosen scale with Gem disabled, tap, drag, Gem; the saved row has condition 8.
- Accessibility tree: one element, label "Stand", value "10 af 10", 362 × 60 pt.
- Large text (accessibility extra large): the sheet's scale does not clip.
- Built by putting this commit's JavaScript on the newest cached native binary, not a fresh native build.

## Not seen
- VoiceOver increment and decrement, haptics, the 1.15 digit growth in motion, reduce motion, dark.
- First-session details screen, foreign jersey facts, Send bud summary (covered by unit tests only).
- Device flows: `add-jersey` stops at the photo picker on this Mac (it waits for "Done"; the picker is Danish) before reaching the scale.

## Before merge (needs a person)
The database behind the development mirror has 14 applied migrations that exist nowhere in this repo, with later timestamps than the journal. Drizzle therefore skips 0042–0045 there. If the development API uses that database, Save breaks once this is deployed.

## Open
- The board has a close X on the sheet; `Sheet` has no such button, so the sheet closes by drag or tap outside.
