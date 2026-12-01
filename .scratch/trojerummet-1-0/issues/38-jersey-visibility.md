# 38 · Own jersey: one three-step visibility choice

Status: ready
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
