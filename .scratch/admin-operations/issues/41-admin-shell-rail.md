# 41 · Admin gets the new shell: a left rail with every place

Status: built
Blocked by: none (needs the design lock, #646, merged)
write-scope: apps/admin/src/**, .scratch/admin-operations/**
Stories: 86, 87, 25

## What to build
Replace the waffle and the header with the Admin 2.0 shell: a left rail that names every place that exists, grouped as Moderation, Collectors, Catalog and System, the open-report count beside Reports, a top bar that will hold Find, and the signed-in Staff member at the bottom with the account menu. Every existing page renders inside the new shell from this ticket on; their bodies move to the new components ticket by ticket.

## Acceptance criteria
- [ ] The rail is 232 px with the lockup at the top and lists, in the lock's order: Moderation (Reports, Conversations), Collectors (Collectors, Jerseys, Offer), Catalog (Clubs and teams, Competitions, Players, Vision Matcher, Ingest), System (Security, Audit log). No place that does not exist yet.
- [ ] Each place has its own address (`/reports`, `/conversations`, `/collectors`, `/jerseys`, `/offer`, `/clubs`, `/competitions`, `/players`, `/vision`, `/ingest`, `/security`, `/audit`). Every old address (`/stamdata?table=…`, `/collectors?table=…`, the drills) still opens the same page by redirect.
- [ ] The active place has `fill.secondary` and `aria-current="page"`. The open-report count sits beside Reports in `mono` and refreshes when a report is closed.
- [ ] The waffle, the wordmark header and the Pin, Notifications and Help buttons are gone. The account menu (Sign out, Account) sits at the bottom of the rail.
- [ ] Below 900 px the rail is a drawer behind a menu icon button; Esc and a click outside close it.
- [ ] `admin.css` gains the lock's ink `#1B1C1F` and `type.body-dense`; the shell uses them. Page bodies are unchanged.
- [ ] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
Admin behaviour tests against a fake API: every place reachable from the rail, every old address redirects, the count, the drawer.

## Notes
- The lock says a page follows Admin 2.0 when Milestone 9 moves it into the new shell. Here the chrome moves at once and each page body moves with its own ticket; the old shell is deleted in this ticket, not in 53. Nicklas confirmed this reading on 2026-12-04.
- Overview, Waitlist, Entitlements, Settings and the rest join the rail with the milestones that build them.

## State 2026-12-04

Built on `development` with the design lock (#646).

Places: `apps/admin/src/components/places.ts` holds the rail's places in the lock's groups and order, each with its address and the drill pages that belong to it (`placeFor` picks the most specific). `legacyAddress` says where an address of the old shell now lives, keeping its page, search and filters: `/stamdata?table=…` goes to Clubs and teams, Competitions or Players; `/collectors?table=…` to the place that shows that table (Vision improve and Auth security keep `table` because they are a place's second view); `/collectors/offers` to `/offer`. Drill addresses did not move.

Routes: `apps/admin/src/AdminRoutes.tsx` (was inline in `App.tsx`). `/` and unknown addresses open Reports, the first place of the rail. A place renders the existing page with only its own tables: `CollectorsPage` takes `tables` and shows the table chips only when a place has two (Vision Matcher, Security); `MasterDataPage` takes `table` and drops the Clubs, Leagues and Players tabs. Without the prop both pages behave as before.

Shell: `AdminShell` is the rail (lockup, groups, places with `aria-current`, the open-report count in `mono` beside Reports, the signed-in Staff member opening Account and Sign out at the bottom), a top bar and the page. The waffle, the wordmark header and Pin, Notifications and Help are gone. Below 900 px the rail is a drawer behind "Open places"; Esc, the scrim or a new page closes it. `admin.css`: ink `#1B1C1F` for `content-primary` and `fill-primary`, `type-body-dense` (14/20) on the rail, and the dead header, waffle and place-tile rules removed.

Back links and audit targets point at the new places (Clubs and teams, Competitions, Players, Reports, Conversations, Offer); signing in goes to `/`, so the routes alone decide where Admin starts (Reports). The Offer page is a place now, so it has no back link and is titled "Offer".

Not as written:
- Until Find (ticket 51), the top bar carries the page's own search field, as the old header did; ticket 43 moves it into the table toolbar.
- Old addresses redirect rather than stay; a bookmark to `/stamdata` or `/collectors?table=…` opens the new place.

Flagged: the landing place (Reports) is not named in the lock; Overview takes it when Milestone 5 builds it.

Tests: `apps/admin/src/components/places.test.ts` (40: groups and order, the place of each page, every moved address), `apps/admin/src/components/admin-shell.test.tsx` (8: rail and lockup, no dead buttons, every place opens and is marked, drill pages, the count and its refresh, account menu, drawer), `apps/admin/src/admin-routes.test.tsx` (11: moved addresses through the real routes, a place's own tables, Master Data without tabs, drills stay) and `apps/admin/src/pages/audit-labels.test.ts` (2: report and offer targets). Tests that described the old place menu now describe the rail (`auth-ops`, `master-data-page`, `ingest-page`, `report-drill`, `audit-table`; `list-view` and `conversations` press the page's own control, since the rail names the same places). 20 mutations, all caught (one, the login's own landing address, removed by sending login to `/`).
