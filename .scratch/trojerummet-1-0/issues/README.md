# Trøjerummet 1.0: tickets

Local tickets (no Linear for now). Spec: `../spec.md`. Rules: `docs/design-system.md`, Revision 2026-11-28.

Screen by screen: `../coverage.md`.

| Milestone | Tickets |
| --- | --- |
| 1 · Fundament | 01–06 |
| 2 · Samling og trøje | 07, 08, 09, 10, 11, 12, 38 |
| 3 · Start og tilføj mange | 13, 14, 15, 16, 17, 18 |
| 4 · Søg, bud og indbakke | 19, 20, 21, 22, 23, 24, 25, 26, 39, 40, 41 |
| 5 · Ønsker og Plus | 27, 28, 29 |
| 6 · Profil og privatliv | 30, 31, 32, 33, 37 |
| 7 · Engelsk og mørk | 34, 35, 42 |
| 8 · Bekræft og Vision | 43, 44 |

Order within milestone 1: 01 → 02 → 03 → 06; 04 can start after 01; 05 is independent; 06 needs 03 and 05. Later tickets state their own `Blocked by`. Milestone 1 is done when Samling's grid runs on the new theme and components in light and dark, and CI refuses raw styling in new code.

Tickets that touch the same folders run one at a time.

## Added 2026-12-01

Nicklas approved five redrawn screens on page 20, in two sets. Each replaces a board an earlier ticket built, so each is a ticket of its own, run after that ticket:

| Ticket | Screen | Replaces the board built by | Status |
| --- | --- | --- | --- |
| 37 | Profile front: the collection is the identity | 30 | landed on development |
| 38 | Own jersey: one three-step visibility choice | 10 | landed on development |
| 39 | Club and national team page: seasons, one card per jersey, wish tile | 21 | landed on development |
| 40 | Send bid: adjust chips and a note with the bid | 23 | landed on development |
| 41 | Inbox: one waiting row per jersey | 24 | in-progress |

38, 39 and 40 all change `apps/api/src/collection`, and 40 and 41 both change `apps/mobile/src/inbox`; run them one at a time. 41 needs no API change. Nicklas settled the open points on 2026-12-01, the last four that evening (the type role `seasonMd`, where the mark **Åben for bud** sits, the Bid note's length and sheet, the bids-on-one-jersey board); each ticket lists them under "Decided" and lists the defaults that stand until he says otherwise. Tickets 37 to 40 have landed on `development`; 41 is in progress. 39 exports the neutral wish jersey from Paper as its first step.

## How the old and new look live side by side

The existing `tokens.ts` and `useTheme()` stay untouched and keep serving screens that are not migrated. The Trøjerummet theme is added beside them, and a surface switches over in its own milestone. The old theme is deleted in milestone 7.

Status values: `ready`, `needs-decision`, `in-progress`, `landed on development` (merged; what was and was not seen on a device is recorded in the ticket), `done`. Statuses were checked against `development` on 2026-12-01 for tickets 13, 15, 17 to 33, 36 to 41; tickets 01 to 12, 14 and 16 have not been re-checked and may be stale.
