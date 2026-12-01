# 38 · Own jersey: one three-step visibility choice

Status: landed on development (#559, 2026-12-01)
Milestone: 2 · Samling og trøje
Blocked by: 10, 36
write-scope: apps/mobile/app/(tabs)/collection/[jerseyId].tsx, apps/mobile/src/jersey-detail/**, apps/mobile/src/ui/**, apps/mobile/src/locales/**, apps/api/src/collection/**, packages/api-contract/src/collection/**, packages/db/**

Runs one at a time with 39 (both touch `apps/api/src/collection`).

## Boards (Paper page 20)
- Egen trøje · Synlighed i tre trin (approved 2026-12-01; replaces 03 Egen trøje)

## What to build
`VisibilityControl` under `JerseyHeader`, above the bid row: **Privat**, **Synlig**, **Åben for bud**, with one line for the chosen step. Remove the two switch rows and the helper "Slået fra, fordi trøjen er privat". See `CONTEXT.md` → Jersey visibility and `docs/design-system.md`, Trøjerummet 5 → Changes 2026-12-01 → Own jersey.

## How it maps to what is stored
Nothing new is stored. `user_jersey.private` and `user_jersey.bidding_enabled` already hold it:

| Step | `private` | `bidding_enabled` |
| --- | --- | --- |
| Privat | true | false |
| Synlig | false | false |
| Åben for bud | false | true |

"Private and open for bids" is not reachable through the API today: `patchPrivate` clears bidding when it sets private, and `patchBidding` writes false while the row is private (`apps/api/src/collection/collection.service.ts`). `CONTEXT.md` says the same. The database itself does not forbid the pair: there is no check on the table, so a seed or a hand-written update could store it.

- **API**: one write, `PATCH /v1/collection/jerseys/:jerseyId/visibility` with `private`, `visible` or `open_for_bids`, that sets both columns in one statement and queues the wish match when the step is open for bids. Today Privat → Åben for bud takes two calls (`/private`, then `/bidding`), and a failure between them leaves the jersey at Synlig. The own jersey response gains the step, read from the two columns. Keep `/private` and `/bidding` until no client calls them.
- **Migration**: no data move. Add a check, `NOT (private AND bidding_enabled)`, after counting such rows on the mirror; if any exist, the migration first sets `bidding_enabled` false on them, and the report says how many.
- **Elsewhere**: Save still gives Synlig, or Privat when **Nye trøjer er private** is on. Accepting a bid still moves Åben for bud to Synlig. Search, Peer profile, favourites and wish matching keep reading the two columns.

## Acceptance criteria
- [ ] The control shows the jersey's step on load, for each of the three stored pairs.
- [ ] Choosing a step saves it in one request; the control changes at once and goes back with an error toast when the save fails.
- [ ] Privat → Åben for bud ends with `private` false and `bidding_enabled` true, and queues the wish match once.
- [ ] Åben for bud → Privat ends with both as in the table; other Collectors can no longer open, find or match the jersey.
- [ ] The API refuses an unknown step, and a step for a jersey the caller does not own.
- [ ] The database refuses `private` and `bidding_enabled` both true; the migration is clean on the mirror and its report is in the hand-over.
- [ ] The line under the control changes with the step. Screen readers hear "Synlighed" and the chosen step, and can change it.
- [ ] The two switch rows, their helper and their copy keys are gone; the lock disc on the Samling tile still follows Privat.
- [ ] Covered at the HTTP contract for all six moves between steps, and in a view-model test for step ↔ columns.

## Open (flag, do not invent)
- The lines for **Privat** and **Synlig** are not drawn. Proposed: "Kun du kan se trøjen." and "Andre kan se trøjen, men ikke byde på den." Nicklas confirms the wording.
- Unanswered bids when the owner leaves Åben for bud: today they stay pending and the owner can still answer them; a bidder keeps a bid on a jersey they can no longer open when it goes Privat. `CONTEXT.md` does not say what should happen. Keep today's behaviour and report it.
- The third cell is drawn wider than the other two (its label is longer); `SegmentedControl` gives equal cells today.
- The cell radius is drawn 10, between `sm` and `md`; use what `SegmentedControl` already uses.
- The bid row on the board reads "To samlere har budt"; ticket 10 built "n bud venter på svar" because the API gives no bidder count. Unchanged here.

## Not drawn
Dark mode ("17 Mørk · Egen trøje" still shows the switches). Large text (three labels in one row: the labels may not truncate; say what happens at the largest size). The Privat and Synlig steps. Saving and save failed. Loading. A jersey that is private because **Nye trøjer er private** is on. "Egen trøje · Åben for bud · slået til" (the toast) was drawn with the switch. English.

## State 2026-12-01

**Built**
- `VisibilityControl` under `JerseyHeader`, above the bid row: Privat, Synlig, Åben for bud, with one line for the chosen step. The two switch rows, their helper and their copy keys are gone.
- A tap shows the step at once and saves it in one request, `PATCH /v1/collection/jerseys/:jerseyId/visibility`. A failed save puts the control back and shows an error toast. A tap made while a save is under way is kept and saved next.
- The API sets both columns in one write under a row lock and queues the wish match (and tells Favorit holders) only when the jersey was not open before. The own jersey response gains `visibility`. `/private` and `/bidding` are kept; the app no longer calls them.
- Migration `0066_user_jersey_private_never_open_for_bids`: a check, `NOT (private AND bidding_enabled)`. On the copy of development: clean, 0 rows held the pair (development has no UserJersey rows at all today), the check is on the table. **It must be run on the development database after merge.**

**Choices not drawn or written down, to confirm**
- The lines for Privat ("Kun du kan se trøjen.") and Synlig ("Andre kan se trøjen, men ikke byde på den.") are the ticket's proposals.
- The failed save reads "Kunne ikke gemme. Prøv igen.", the words Profil uses.
- The third cell takes more of the row because its label is longer (the lock allows it); the board's fixed 1.3 is not used. Radii, the track padding and the label role are what `SegmentedControl` already has (board: 14, 4, 10 and 15/18). The line is `caption` 13/19 (board: 14/18). Spacing is the nearest step on the scale: 16 above, 8 between, 8 below (board: 18, 10, 6).
- The toast "Trøjen er åben for bud" shows when a jersey becomes open, not when the step it already has is chosen.
- A screen reader hears each cell as "Synlighed, *step*" and whether it is chosen.
- Read as stored, private and open for bids together would be private.

**Open, unchanged**
- Unanswered bids when a jersey leaves Åben for bud stay pending and the owner can still answer them; the bid row stays on the screen in every step. A bidder keeps a bid on a jersey that went Privat.
- Dark mode, the saving state and loading are not drawn.

**Seen on the iOS 27 simulator** (local API, Test Collector; cached native binary with this branch's JavaScript; taps by hand through the simulator tool, because Maestro's driver did not start on the freshly erased simulator): a jersey loaded as Synlig with one unanswered bid, as Privat without a bid, and as Synlig without a bid; Synlig to Åben for bud with the toast; Åben for bud to Privat; Privat straight to Åben for bud; the stored columns read from the local database after each; the bid row staying in all three steps; the lock on the Samling tile after Privat; a save with the API stopped (back to Privat, error toast); the control at the largest text size.

**Not seen**: a jersey loaded as Åben for bud after a fresh load, two fast taps on a real touch screen (the tool delivers taps late), the opened-push to a Favorit holder, dark mode (the app stayed light when the simulator went dark), screen reader, haptics, small phones, Android, a physical device, hosted Device flows.

**Gaps**
- No slice flow of its own was written for this ticket.
- One API test, "stores grid JPEG on save and serves variant=grid", failed once in the full run while other checks ran beside it, and passed alone and in its whole file.

**Outside the write-scope**: `apps/mobile/src/api/bidding.ts` (one client call replaces two), `apps/mobile/tests/kit-form-components.test.ts`, `apps/api/tests/collection.test.ts` and `wishlist-match.test.ts`, `packages/api-contract/src/index.ts` and its test.

## State 2026-12-01, second round (asked for by Nicklas)

**Large text: the steps stack**
- When the three labels with their cell padding do not fit side by side, the cells sit under each other, full width, each at least 44 high, with the same raised look for the chosen one. No label is cut, shrunk or broken inside a word; every step is on screen and can be tapped. At sizes where they fit, nothing changes: one row.
- The choice is made from widths measured on screen (the track and each label), so it follows the text size and the phone's width, not a list of sizes. `SegmentedControl` has it as `stackWhenTight`; only `VisibilityControl` turns it on. Samling's Gitter and Stativ are unchanged.
- `docs/design-system.md` has no rule for a `SegmentedControl` at large text (only "Dynamic Type without clipped heights" and the one-line rule for `SeasonTabs`), and the lock is outside this ticket's write-scope, so it is not edited. **Proposed for the lock**, `SegmentedControl` row: "When the labels do not fit one row at the Collector's text size, the cells stack: full-width rows, at least 44 high, the chosen one raised as before. A label is never cut, shrunk or broken inside a word. `VisibilityControl` always stacks this way; other uses opt in."

**Device flows**: `KIT-287`, `KIT-297`, `KIT-298` and `KIT-413` use the control where they used the switches: on is Åben for bud, off is Synlig, private is Privat. KIT-287's screenshot 03 now scrolls to the Signeret row (the page's last), since the switches it ended on are gone; its file name is kept. Maestro started this time, so each was run once on the simulator:

| Flow | Steps on the new control | Where the run stopped |
| --- | --- | --- |
| KIT-287 | passed (03 and 07, AGF reads Privat) | later, at the added photo (`jersey-detail-strip-photo-1`), after the system photo picker |
| KIT-413 | passed (Åben for bud on FC København) | later, at e2e_peer's sign-in: the Cookies sheet covers the screen |
| KIT-298 | not reached | earlier, at e2e_peer's sign-in: the same Cookies sheet |
| KIT-297 | not reached | earlier, after Send bud: `send-bid-open` did not come back |

None of the four ran green to the end. The three stops are in steps this ticket did not write and outside what it changes (the flows' own sign-in steps do not close the Cookies sheet, which only `subflows/sign-in-ui.yaml` does; Send bud and the photo picker); they are not fixed here.

**Seen on the iOS 27 simulator**: one row at the default text size (and one step below it); at the largest accessibility size the three steps stacked, all on screen, the third tapped and stored as open for bids, the chosen row raised.

**Not seen**: the sizes in between, where the row turns into the stack; a narrower phone; the stack in dark mode; a screen reader on the stack. At the largest size the toast "Trøjen er åben for bud" is cut after two lines and lies over the control while it shows; `Toast` is not part of this ticket.
