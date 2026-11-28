# Trøjerummet 1.0: milestone 1, Fundament

Local tickets (no Linear for now). Spec: `../spec.md`. Rules: `docs/design-system.md`, Revision 2026-11-28.

Order: 01 → 02 → 03 → 06. 04 can start after 01. 05 is independent. 06 needs 03 and 05.

Done when Samling's grid runs on the new theme and components in light and dark, and CI refuses raw styling in new code.

## How the old and new look live side by side

The existing `tokens.ts` and `useTheme()` stay untouched and keep serving screens that are not migrated. The Trøjerummet theme is added beside them, and a surface switches over in its own milestone. The old theme is deleted in milestone 7.

Status values: `ready`, `in-progress`, `done`.
