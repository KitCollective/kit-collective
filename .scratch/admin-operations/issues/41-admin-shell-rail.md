# 41 · Admin gets the new shell: a left rail with every place

Status: draft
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
