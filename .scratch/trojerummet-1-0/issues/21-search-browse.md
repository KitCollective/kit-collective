# 21 · Club, national team, player, kit and collector pages

Status: landed on development
Milestone: 4 · Søg, bud og indbakke
Blocked by: 20
write-scope: apps/mobile/app/(tabs)/search/**, apps/mobile/src/search/**

## Boards (Paper page 20)
- Søg · Klub · Arsenal (renamed "Forældet · Søg · Klub · Arsenal" on 2026-12-01; ticket 39 builds its replacement)
- Søg · Landshold · Danmark
- Søg · Spiller · Lionel Messi
- Søg · Kit · Åbne for bud
- Søg · Kit · Ingen åbne for bud
- Søg · Samlerprofil · mads_k

## What to build
Restyle the five browse pages.

## Acceptance criteria
- [x] Each page uses the shared tile and header.
- [x] A kit with nothing open for bid offers a wish.

## Built

- Club, national team, player and kit pages: shared back header, mark, name, count (the kit: type and season), two-column shared tiles.
- Kit with nothing open for bid: "Ønsk denne" opens Nyt ønske after Plus; without Plus it opens the paywall.
- Collector: avatar, city and count, about me, "Skriv besked", "Alle" and "Åbne for bud" tabs.
- Rapportér and Blokér now ask before acting, in one Sheet.
- Which jerseys are open for bid comes from the existing open-for-bid list; the page and drill responses do not say.

## Open

- Nyt ønske does not read the facets "Ønsk denne" sends, so the form opens empty (wishlist files, outside this scope).
- Tiles show the kit type, not the player, and the kit page shows no second line: the drawn "Str. L, stand 9" breaks the tile rule (no size or condition on tiles), and the response has no condition.
- "Ønsk denne" on a typeahead search whose jerseys are all closed is not built (it is in the lock, not in this ticket).
- Copy not drawn: the Rapportér and Blokér confirmations, loading, offline and not found.

## Not seen

- No screen was opened in a simulator or on a device. No device flow was run.
- Report, block, the paywall and the wish push were not exercised against a running API.
