# Trøjerummet 1.0: tickets

Local tickets (no Linear for now). Spec: `../spec.md`. Rules: `docs/design-system.md`, Revision 2026-11-28.

Screen by screen: `../coverage.md`.

| Milestone | Tickets |
| --- | --- |
| 1 · Fundament | 01–06 |
| 2 · Samling og trøje | 07, 08, 09, 10, 11, 12 |
| 3 · Start og tilføj mange | 13, 14, 15, 16, 17, 18 |
| 4 · Søg, bud og indbakke | 19, 20, 21, 22, 23, 24, 25, 26 |
| 5 · Ønsker og Plus | 27, 28, 29 |
| 6 · Profil og privatliv | 30, 31, 32, 33 |
| 7 · Engelsk og mørk | 34, 35 |

Order within milestone 1: 01 → 02 → 03 → 06; 04 can start after 01; 05 is independent; 06 needs 03 and 05. Later tickets state their own `Blocked by`. Milestone 1 is done when Samling's grid runs on the new theme and components in light and dark, and CI refuses raw styling in new code.

Tickets that touch the same folders run one at a time.

## How the old and new look live side by side

The existing `tokens.ts` and `useTheme()` stay untouched and keep serving screens that are not migrated. The Trøjerummet theme is added beside them, and a surface switches over in its own milestone. The old theme is deleted in milestone 7.

Status values: `ready`, `needs-decision`, `in-progress`, `done`.
