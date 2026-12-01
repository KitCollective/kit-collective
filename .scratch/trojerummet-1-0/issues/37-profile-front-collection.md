# 37 · Profile front: the collection is the identity

Status: needs-decision
Milestone: 6 · Profil og privatliv
Blocked by: 09, 30, 31
write-scope: apps/mobile/app/(tabs)/profile/index.tsx, apps/mobile/src/profile/**, apps/mobile/src/ui/**, apps/mobile/src/locales/**

## Boards (Paper page 20)
- Profil · Samlingen er identiteten (approved 2026-12-01; replaces 11 Profil)

## What to build
The Profil front as `docs/design-system.md`, Trøjerummet 5 → Changes 2026-12-01 → Own Profil front, describes it: header with settings (no share button in the first version), identity with a compact **Rediger** and the city, the rail strip of the five newest jerseys with the count and **Se som andre** under it, the Sides collected as a heading and a crest row, then the Favoritter and KitCollective+ rows.

New in `src/ui`: `Button` size `compact`, `JerseyRail` `strip`, `CrestRow`. The rest exists from 09, 30 and 36.

No API or database change is needed for what is decided:
- **Newest jerseys** and **the jersey count**: the own jersey list the front already loads, newest first.
- **Sides collected** ("12 klubber og landshold") and the crests: the distinct clubs and national teams in that same list. `crestFilters` in `src/collection/collection-view-model.ts` already builds them with their mark; order them by jersey count here.

## Decided 2026-12-01 (Nicklas)
- **No share button** in the first version. It is deferred, not dropped: it returns when a public profile page exists (`apps/web` has only the landing page).
- **"Samler siden *år*" is dropped.** The identity line shows the city per Vis by and nothing else.
- **A slice on the rail opens that jersey**, as a tile in Samling does.
- **A crest opens Samling filtered to that side**, through the crest filter Samling already has.

## Still open (Nicklas)
1. **The jersey count's type**: drawn Saira Extra Condensed 800 at 30/30. No type role sits between `seasonSm` (22) and `season` (44); a new role is Nicklas's decision (see the lock's Open list). Ticket 39 needs the same answer. **This is the one thing that keeps the ticket at `needs-decision`.**
2. **"+n" on the crest row**: what a tap opens (proposed: Samling without a filter).
3. **Avatar size**: drawn 56; the sizes are 32, 48 and 64. It stays 64 unless a size is added.
4. **Se som andre and Peer profile** keep their present composition unless boards say otherwise.

Points 2 to 4 have a stated default and do not block.

## Acceptance criteria
- [ ] The front shows header, identity, rail strip, count line, sides heading, crest row and the two rows, in that order, and nothing else.
- [ ] The rail shows the five newest jerseys; with fewer than five the slices keep their width; with none the front shows no rail and no crest row, and offers to add a jersey (not drawn: follow `EmptyState`).
- [ ] The sides count and the crests come from the own jersey list, tested as a pure function: club and national team both count, a side with several jerseys counts once, more than five sides give five crests and "+n".
- [ ] A side without a mark shows the `Crest` text fallback.
- [ ] A slice on the rail opens that jersey; a crest opens Samling with that side chosen in the crest filter, and back returns to Profil.
- [ ] **Rediger** opens Rediger profil, **Se som andre** opens the own peer view, settings opens Indstillinger, Favoritter and KitCollective+ open as today.
- [ ] The identity line shows the city per Vis by and no year; with the city hidden the line is not shown.
- [ ] The header has the settings button only; no share button is built.
- [ ] Every string comes from the locale files.

## Not drawn
Dark mode. Large text (the count line and the crest row must wrap, not clip). Loading (follow `Skeleton`, shaped like the rail and the rows). Load error (follow the system error board). No jerseys. One to four jerseys. Fewer than six sides (no "+n"). A long Handle beside **Rediger**. The plan states other than "Gratis prøve". English.
