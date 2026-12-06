# 51 · Find (⌘K) reaches any Collector, jersey, report, team, kit, player or place

Status: built
Blocked by: 41
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**, apps/api/src/catalog/**
Stories: 88

## What to build
The command palette from the lock: `⌘K` or the Find field opens it; results grouped as Places, Collectors, Jerseys, Reports, Teams, Kits, Players, at most five each, each with its identity cell; `↵` opens the record.

## Acceptance criteria
- [x] `GET /v1/admin/find?q=` answers the groups in one call, Staff only (401, 403), at least two characters (400).
- [x] Places match by name on the client; records come from the API.
- [x] Arrow keys move across groups; `esc` closes; no match says the term.
- [x] Reading writes no audit record.
- [x] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
`/v1/admin/find` over HTTP against a real Postgres with one record of each kind; Admin behaviour tests against a fake API.

## Notes
- Flags (lock: Admin 2.0 · 5, Flag, 2026-12-04): a result that carries a country shows its flag beside the name, with the Flag component from ticket 47.

## State 2026-12-05

Built (this PR): Find in the top bar, the command palette, and `GET /v1/admin/find?q=`.

API: `GET /v1/admin/find?q=` (`AdminFindController`, `AdminFindService` in `apps/api/src/admin`), Staff only (401 without a session, 403 for a Collector). The term is trimmed and must be 2 to 100 characters, and no other parameter is taken (400). One answer carries six record groups, at most five each (`ADMIN_FIND_GROUP_SIZE`), one SQL statement per group whatever the term matches (six in all, run together); labels, country names and codes, marks, photos and the first jersey photo are read inside those statements. Reading writes no audit record. Contract: `packages/api-contract/src/admin/find.ts` (`adminFindQuerySchema`, `adminFindResultSchema`).

What each group matches and in which order:
- Collectors: handle or e-mail contains the term; by handle.
- Jerseys and Kits: every word of the term matches the side (any label or alias of its Club or national team), the season, the type, or for a kit the variant ("liverpool 2005 home"); jerseys newest first, kits by newest season, then side and type.
- Reports: the reason, or the handle or e-mail of the Collector it is about; newest first. A report whose Collector is gone answers `handle: null`.
- Teams (Clubs and national teams together) and Players: any label or alias contains the term; only those the catalog lists show (an English or language-neutral label), by name. Not by country: a country term would flood the group.
Matching is case-insensitive "contains"; `%` and `_` match themselves.

Admin: `apps/admin/src/components/Find.tsx`, mounted in `AdminShell`'s top bar. The field ("Find", `⌘K`) or `⌘K` / `Ctrl+K` anywhere opens the palette; the same keys close it. Places match their name on the client from the first character, in rail order, at most five, and open with the view they last had (as the rail does). Records are asked for once typing pauses 150 ms and the term has two characters. Groups show in the lock's order (Places, Collectors, Jerseys, Reports, Teams, Kits, Players), an empty group is left out. `↑ ↓` move across groups (stopping at the ends), `↵` or a click opens the record (the active result scrolls into view), `esc` or a click on the scrim closes and gives focus back to the field, which opens empty next time. No match says "Nothing found for “term”", only once the records have answered. Where each opens: a Collector `/collectors/:id`, a jersey `/collectors/:userId/jerseys/:id`, a report `/collectors/reports/:id`, a Club `/stamdata/clubs/:id`, a kit `/stamdata/kits/:id`, a player `/stamdata/players/:id`.

Identity cells: a Collector is the person cell (initials, Staff in ink; handle over e-mail); a jersey and a kit the jersey cell (36 × 48 photo or an empty grey slot; side over `season · type` in mono); a team the team cell (stored mark, else a national team's flag as the mark, else the monogram; name over the country with its flag). Flags per Admin 2.0 · 5, Flag, with `Flag` / `CountryName` from ticket 47: a country with no name is named by its code.

Gaps (flagged, not invented beyond the smallest reading):
- Places, reports and players have no identity cell in the lock. Built: a place is its name over its rail group, with no slot. A report leads with the reported jersey's photo, else the reported Collector's initials; "@handle" (or "Deleted collector") over the reason (or "No reason given"), and a neutral status pill. A player is the team cell's shape (photo or monogram; name over country), as the Players list shows it.
- A national team has no record page. It is listed, disabled, with the hint "No record page yet" (the lock's rule for a menu item Staff may not use), and the arrows pass over it.
- A kit's variant is not in the lock's `season · type`; it follows the type ("2023/24 · away Cup").
- The lock gives no loading or error state for the palette. Places show at once; records appear when they answer; a failed read is one line in `danger` and the places stay.
- The look of the Find field is not locked beyond "a field showing Find and ⌘K": a grey pill field, 36 px, the search icon, "Find" and `⌘K` in mono. The palette's top offset (12 vh), radius (`radius.md`) and the absence of a shadow are not locked either.
- `⌘K` is shown on every platform; `Ctrl+K` works too.

Tests: `apps/api/tests/admin-find.test.ts` (new, 23: 401, 403, 400 for no term, an empty one, one character, one between spaces, over 100 and an extra parameter; every group with its identity; word-by-word jerseys and kits; an alias, never a hidden label; English over language-neutral names; a jersey whose side shows no name; reports by reason and by the reported Collector; at most five per group in order; `%` and `_`; six statements for a full, a crowded and an empty answer; no audit record). `apps/admin/src/components/find.test.tsx` (new, 29, against a fake API: the field and `⌘K` / `Ctrl+K`, groups in order with identity cells and flags, places on the client, arrows across groups, `↵` to each kind's page, a place's last view, click, `esc` and focus, the scrim, no match with the term, nothing said before the answer, one request per pause, the error line, a country named by its code, a report with no reason, a national team with a mark, the active result kept in view).

Mutation runs (scripts kept outside the repo): Admin 56 mutations over `Find.tsx` and the shell: 49 caught first; the 6 that lived were closed by tests for a country named by its code, a report with no reason, a national team with a mark, and "nothing found" before the answer; one (an image without a path) is caught by the typecheck, not a test. API: 45 mutations over the service and controller. A first run counted database timeouts as caught (the machine was loaded by parallel sessions), so the runner was changed to count only assertion failures and the run repeated: 40 of 43 caught, the 3 that lived closed by tests for a handle that is not in the e-mail, English over language-neutral names and a side with no shown name. Two more lived in the first run and are equivalent: the `entity_type` filters on the label and mark lookups change no result (ids are UUIDs) and stay for the indexes. One (no 400 branch) is caught by the typecheck.

Checked in the browser: the local API and Admin on a copy of the demo database with one record of each kind added. `⌘K` opens, "fc" gives Jerseys, Reports, Teams (with flags) and Kits; arrows past the palette's edge scroll the active result into view (found here, fixed and tested); `↵` opens the kit page and gives focus back to Find; "den" shows Denmark men with its flag as the mark, disabled with "No record page yet"; "e" shows five places; "demo" five Collectors and a report; "kevin" a player with "No country"; a term with no match says "Nothing found for …". The staff audit log stayed empty.
