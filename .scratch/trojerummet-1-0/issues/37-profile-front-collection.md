# 37 · Profile front: the collection is the identity

Status: needs-decision
Milestone: 6 · Profil og privatliv
Blocked by: 09, 30, 31
write-scope: apps/mobile/app/(tabs)/profile/index.tsx, apps/mobile/src/profile/**, apps/mobile/src/ui/**, apps/mobile/src/locales/**

## Boards (Paper page 20)
- Profil · Samlingen er identiteten (approved 2026-12-01; replaces 11 Profil)

## What to build
The Profil front as `docs/design-system.md`, Trøjerummet 5 → Changes 2026-12-01 → Own Profil front, describes it: header with share and settings, identity with a compact **Rediger**, the rail strip of the five newest jerseys with the count and **Se som andre** under it, the Sides collected as a heading and a crest row, then the Favoritter and KitCollective+ rows.

New in `src/ui`: `Button` size `compact`, `JerseyRail` `strip`, `CrestRow`. The rest exists from 09, 30 and 36.

No API or database change is needed for what is decided:
- **Newest jerseys** and **the jersey count**: the own jersey list the front already loads, newest first.
- **Sides collected** ("12 klubber og landshold") and the crests: the distinct clubs and national teams in that same list. `crestFilters` in `src/collection/collection-view-model.ts` already builds them with their mark; order them by jersey count here.

## Needs decision (Nicklas) before this starts
1. **"Samler siden 2019"** cannot be derived. `user.created_at` is the day the account was made, so it can only say when the Collector joined KitCollective, and no account is older than the app. Choices: leave the year out (the line shows the city only); show the joining year under other words; or add an optional year the Collector sets on Rediger profil (a new column, API field and row: a ticket of its own, outside this write-scope).
2. **Share** has no target: there is no public profile page (`apps/web` has only the landing page). Choices: leave the button out until one exists, or say what is shared.
3. **Taps**: what a slice on the rail opens (that jersey, or Samling), and whether the crest row opens anything (Samling filtered to that side would fit the crest filter).
4. **The jersey count's type**: drawn Saira Extra Condensed 800 at 30/30. No type role sits between `seasonSm` (22) and `season` (44); a new role is Nicklas's decision (see the lock's Open list). Ticket 39 needs the same answer.
5. **Avatar size**: drawn 56; the sizes are 32, 48 and 64. It stays 64 unless a size is added.
6. **Se som andre and Peer profile** keep their present composition. Say so, or ask for boards.

## Acceptance criteria
- [ ] The front shows header, identity, rail strip, count line, sides heading, crest row and the two rows, in that order, and nothing else.
- [ ] The rail shows the five newest jerseys; with fewer than five the slices keep their width; with none the front shows no rail and no crest row, and offers to add a jersey (not drawn: follow `EmptyState`).
- [ ] The sides count and the crests come from the own jersey list, tested as a pure function: club and national team both count, a side with several jerseys counts once, more than five sides give five crests and "+n".
- [ ] A side without a mark shows the `Crest` text fallback.
- [ ] **Rediger** opens Rediger profil, **Se som andre** opens the own peer view, settings opens Indstillinger, Favoritter and KitCollective+ open as today.
- [ ] The identity line shows the city per Vis by, and the year only if decision 1 gives it a source.
- [ ] Share is built only if decision 2 gives it a target.
- [ ] Every string comes from the locale files.

## Not drawn
Dark mode. Large text (the count line and the crest row must wrap, not clip). Loading (follow `Skeleton`, shaped like the rail and the rows). Load error (follow the system error board). No jerseys. One to four jerseys. Fewer than six sides (no "+n"). A long Handle beside **Rediger**. The plan states other than "Gratis prøve". English.
