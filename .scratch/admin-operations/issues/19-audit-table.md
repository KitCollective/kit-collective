# 19 · Staff can read the audit log in Admin

Status: draft
Blocked by: 14
write-scope: apps/admin/src/pages/CollectorsPage.tsx, apps/admin/src/pages/**, apps/admin/src/components/**, apps/admin/src/styles/admin.css
Stories: 29

## What to build
An Audit table on User Data, as another chip beside the existing tables. Newest first, paged, filterable by actor, action and target type; a target opens its drill when it has one.

## Acceptance criteria
- [ ] The table shows time, actor, action, target and reason, newest first, 50 a page with the shared pager.
- [ ] Filters for actor, action and target type send the matching query keys; the table state is in the address like the other tables (ticket 09).
- [ ] A Collector target opens the Collector drill; a target that no longer exists reads as deleted and does not link.
- [ ] Before and after can be opened on a row, in plain field names, not raw JSON.
- [ ] Loading, empty and error states as on the other tables.

## Seams
Behaviour tests of the page against a fake API, like `list-view.test.tsx`.

## Notes
- The row detail for before and after is not in the design lock. Use the existing Sheet and flag the gap.
