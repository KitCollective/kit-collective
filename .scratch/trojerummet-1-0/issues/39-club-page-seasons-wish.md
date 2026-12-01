# 39 · Club and national team page: seasons, one card per jersey, wish tile

Status: needs-decision
Milestone: 4 · Søg, bud og indbakke
Blocked by: 21, 27
write-scope: apps/mobile/app/(tabs)/search/**, apps/mobile/src/search/**, apps/mobile/src/ui/**, apps/mobile/app/wish.tsx, apps/mobile/src/wishlist/**, apps/mobile/src/locales/**, apps/api/src/collection/**, packages/api-contract/src/collection/**

Runs one at a time with 38 (both touch `apps/api/src/collection`).

## Boards (Paper page 20)
- Søg · Klub · Sæsoner og ønske (approved 2026-12-01; replaces Søg · Klub · Arsenal)

## What to build
The Club page as `docs/design-system.md`, Trøjerummet 5 → Changes 2026-12-01 → Søg: Club page, describes it: crest, name and the count line ("4 trøjer, 1 åben for bud"); `SeasonTabs` with **Alle** first; a two-column grid with one `JerseyTile` `offer` per non-private jersey, those open for bids first and marked **Åben for bud**; `WishTile` as the last cell.

New in `src/ui`: `TextTabs` `season` (`SeasonTabs`), `JerseyTile` `offer`, `WishTile`.

**Club and national team** (decided 2026-12-01). The national team page follows the same pattern; its board ("Søg · Landshold · Danmark") is not redrawn, so read it with the club page's parts. The player page gets no season row and no wish tile. See "Where the Club page pattern applies" in the lock.

## What the page needs that the drill response lacks
`collectionDiscoverCatalogDrillSchema` gives each jersey its season, type, size, owner Handle and photos. Missing:
- whether each jersey is open for bids (ticket 21 reads it from the separate open-for-bid list);
- the player name and number on the card's second line;
- the owner's city, served per Vis by (country only when the city is hidden);
- the two counts for the header line (non-private jerseys, and those open for bids);
- the seasons for the row: those with at least one non-private jersey. They, the counts and the order (open for bids first) can be built from the jerseys on the page only if the response is never capped.

The photo count is the length of `photos`.

**Nyt ønske** does not read facets it is sent (open in ticket 21), so the wish tile needs `wish.tsx` to accept a club or a national team, and a season when one is chosen.

## Decided 2026-12-01 (Nicklas)
- **The grid lists every non-private jersey**, as `CONTEXT.md` says. Jerseys open for bids come first and carry the mark **Åben for bud**.
- **The season row lists only seasons from which at least one Collector has a non-private jersey.** There are no muted seasons, so the contrast question about the muted colour is closed.
- **The national team page follows the same pattern.** The player page gets no season row and no wish tile.
- **The wish tile shows the neutral wish jersey**: one grey outline of a jersey on a hanger, drawn once, no club colours and no player. It is on the board "Søg · Klub · Sæsoner og ønske" (the node "Neutral ønske-trøje"). **The asset still has to be exported from Paper**; this ticket cannot finish the tile without it. Mail 11 (E-mail 2.0, ticket 05) uses the same asset.

## Still open (Nicklas)
1. **The season type**: drawn Saira Extra Condensed 800 at 28/30 in the row and 26/28 on the card and the wish tile. No type role sits between `seasonSm` (22) and `season` (44); a new role is Nicklas's decision (see the lock's Open list). Ticket 37 needs the same answer. **This keeps the ticket at `needs-decision`.**
2. **Where the mark sits.** The board draws **Åben for bud** as a white pill bottom-right on the photo, where the photo count sat; the photo count ("2 fotos") is no longer on the board, and `JerseyTile` puts its one badge top-left. Where the mark and the count sit when a jersey has both is not drawn. **This also blocks the card.**
3. **The count line** with no jersey open for bids, and with one jersey in all (proposed: "4 trøjer, ingen åbne for bud"; "1 trøje, 1 åben for bud").
4. **Order inside the two groups** (proposed: newest first, as today).
5. **The neutral wish jersey's values**: a 2.5 stroke in `#B9BAB5` on `#F4F4F2`, radius 14. Neither colour is a token, 14 is not on the radius scale, and no dark version is drawn.
6. **A chosen season and the wish**: proposed that the wish starts with the side and the chosen season; with **Alle** only the side.
7. **Crest size**: the board now draws 56; the lock says 52.

Points 3 to 7 have a stated default or do not stop the build.

## Acceptance criteria
- [ ] A jersey with several photos is one card, with "n fotos" on the photo; a jersey with one photo shows no count.
- [ ] A card shows season and size, type and player, Handle and city; no crest or club line; no condition, no price.
- [ ] The season row starts on **Alle**, newest season first; choosing a season filters the grid in place and the underline slides; the back button leaves the page, not the season.
- [ ] A season label is one unbroken line that never shrinks: `numberOfLines` 1, no flex shrink on the item, no break inside the label ("11/12" never becomes "11/1" over "2", "ALLE" never "ALL" over "E"), and no truncation.
- [ ] The row is one line and scrolls sideways when the seasons do not fit; the last label in view may be cut by the screen edge.
- [ ] At the largest Dynamic Type size the row is still one line: it grows taller and does not wrap.
- [ ] A test holds this for a club with many seasons at large text: the recipe for a season item is tested to give one line and no shrink, and a device flow opens a club with at least twelve seasons at the largest accessibility text size and screenshots the row (the flow runs only in CI; say so if it has not run).
- [ ] The season row holds exactly the seasons with at least one non-private jersey on the page; no season is muted or disabled.
- [ ] The grid shows every non-private jersey, those open for bids first; a jersey open for bids carries **Åben for bud**, which a screen reader also hears, and one that is not carries no mark.
- [ ] The header line counts all jerseys and those open for bids, singular and plural ("4 trøjer, 1 åben for bud").
- [ ] The wish tile is the last cell. With Plus it opens Nyt ønske with the club or national team filled in; without Plus it opens the paywall first.
- [ ] The wish tile shows the exported neutral wish jersey and nothing else: no club colours, crest, player or number, and no photo of a real jersey.
- [ ] The national team page has the same header line, season row (years), cards and wish tile.
- [ ] A blocked Collector's jerseys and private jerseys are not on the page or in the counts.
- [ ] Building the season row and the cards from a response is tested as a pure function; the new response fields are covered at the HTTP contract.
- [ ] The player page has no season row and no wish tile; the kit page looks and behaves as before.

## Not drawn
Dark mode. Large text (the season row scrolls; the card's lines may wrap to two). A chosen season. A chosen season with nothing to show (only the wish tile). A club with no jerseys at all. Loading (follow `Skeleton`, shaped like the row and the cards). Load error and offline (follow the system boards; search loading and offline are still not drawn). Many seasons (the row scrolls sideways; where it starts is not drawn). A card whose owner hides the city. The wish tile after the Collector already has a wish for the club. A card that is open for bids and has several photos. The redrawn national team page. The neutral wish jersey in dark mode. English.
