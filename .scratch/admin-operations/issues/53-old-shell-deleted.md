# 53 · The old shell's pieces are gone, and the Milestone 9 demo holds

Status: draft
Blocked by: 43 to 52
write-scope: apps/admin/src/**, .scratch/admin-operations/**, docs/design-system.md
Stories: the completion of Milestone 9

## What to build
Delete what the old shell left: the old data table styles, `FiltersSheet`, `HeaderSearch`, zebra and waffle CSS, native selects, `ConfirmSheet`. Move the Audit log onto the data table. Then hold the demo.

## Acceptance criteria
- [ ] No page imports a removed piece; a test lists the old class names and fails if any is in the build.
- [ ] The Audit log runs on the data table with filters with counts on action and target.
- [ ] `docs/design-system.md`: the superseded `admin` lines are removed now that no page uses them (Nicklas approves the edit).
- [ ] Demo, in a browser: Find opens a Collector; Collectors filtered to trials and sorted by join date; a Vision miss read in plain words and a proposal applied; the Offer asks before it changes.
- [ ] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
Admin build and behaviour tests; the demo in a browser.
