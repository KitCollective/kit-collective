# 39 · Club page: seasons, one card per jersey, wish tile

Status: needs-decision
Milestone: 4 · Søg, bud og indbakke
Blocked by: 21, 27
write-scope: apps/mobile/app/(tabs)/search/**, apps/mobile/src/search/**, apps/mobile/src/ui/**, apps/mobile/app/wish.tsx, apps/mobile/src/wishlist/**, apps/mobile/src/locales/**, apps/api/src/collection/**, packages/api-contract/src/collection/**

Runs one at a time with 38 (both touch `apps/api/src/collection`).

## Boards (Paper page 20)
- Søg · Klub · Sæsoner og ønske (approved 2026-12-01; replaces Søg · Klub · Arsenal)

## What to build
The Club page as `docs/design-system.md`, Trøjerummet 5 → Changes 2026-12-01 → Søg: Club page, describes it: crest, name and the count of jerseys open for bids; `SeasonTabs` with **Alle** first; a two-column grid with one `JerseyTile` `offer` per jersey; `WishTile` as the last cell.

New in `src/ui`: `TextTabs` `season` (`SeasonTabs`), `JerseyTile` `offer`, `WishTile`, the type role `seasonMd` (shared with 37: whoever lands first adds it).

**Club only.** The national team page has the same anatomy and the pattern fits it without change, but it is not redrawn and not decided. The player page takes neither the season row nor the wish tile. See "Where the Club page pattern applies" in the lock.

## What the page needs that the drill response lacks
`collectionDiscoverCatalogDrillSchema` gives each jersey its season, type, size, owner Handle and photos. Missing:
- whether each jersey is open for bids (ticket 21 reads it from the separate open-for-bid list);
- the player name and number on the card's second line;
- the owner's city, served per Vis by (country only when the city is hidden);
- the count of jerseys open for bids for the header line;
- the seasons for the row, with whether each has a jersey open for bids. They can be built from the jerseys on the page only if the response is never capped.

The photo count is the length of `photos`.

**Nyt ønske** does not read facets it is sent (open in ticket 21), so the wish tile needs `wish.tsx` to accept a club, and a season when one is chosen.

## Needs decision (Nicklas) before this starts
1. **What the grid lists.** The board shows and counts only jerseys open for bids ("1 trøje åben for bud", one card). `CONTEXT.md` says a Search catalog drill lists every non-private jersey, and lists "limiting Search to open-for-bids rows only" under Avoid. Either the Club page lists only jerseys open for bids (then `CONTEXT.md` changes first), or it lists every non-private jersey and only the count and the muted seasons speak about open for bids (then the card needs a way to show which are open).
2. **Muted seasons.** Which seasons are in the row: those with a visible jersey, or every season the club has in master data. And whether a muted season can be chosen. If it can, it may not use `contentDisabled` (2.3:1, "never readable text") and needs a second signal.
3. **National team page**: apply the same pattern now, or wait for a board.
4. **The neutral jersey** on the wish tile: a drawn jersey, or a bundled AI-generated one with no real club (the rule for the welcome rail). The Henry 12 photo on the board is a stand-in and is not to be used.
5. **A chosen season and the wish**: proposed that the wish starts with the club and the chosen season; with **Alle** only the club.

## Acceptance criteria
- [ ] A jersey with several photos is one card, with "n fotos" on the photo; a jersey with one photo shows no count.
- [ ] A card shows season and size, type and player, Handle and city; no crest or club line; no condition, no price.
- [ ] The season row starts on **Alle**, newest season first; choosing a season filters the grid in place and the underline slides; the back button leaves the page, not the season.
- [ ] A season with no jersey open for bids is muted, and a screen reader hears that nothing is open for bids there.
- [ ] The header line counts the jerseys open for bids, singular and plural ("1 trøje åben for bud", "n trøjer åbne for bud").
- [ ] The wish tile is the last cell. With Plus it opens Nyt ønske with the club filled in; without Plus it opens the paywall first.
- [ ] The wish tile shows a neutral jersey: no club, crest, player or number, and no photo of a real jersey.
- [ ] A blocked Collector's jerseys and private jerseys are not on the page or in the counts.
- [ ] Building the season row and the cards from a response is tested as a pure function; the new response fields are covered at the HTTP contract.
- [ ] The national team, player and kit pages look and behave as before.

## Not drawn
Dark mode. Large text (the season row scrolls; the card's lines may wrap to two). A chosen season. A chosen season with nothing to show (only the wish tile). A club with no jerseys at all. Loading (follow `Skeleton`, shaped like the row and the cards). Load error and offline (follow the system boards; search loading and offline are still not drawn). Many seasons (the row scrolls sideways; where it starts is not drawn). A card whose owner hides the city. The wish tile after the Collector already has a wish for the club. English.
