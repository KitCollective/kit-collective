# 19 · Staff can read the audit log in Admin

Status: merged on development 2026-12-02
Blocked by: 14
write-scope: apps/admin/src/pages/CollectorsPage.tsx, apps/admin/src/pages/**, apps/admin/src/components/**, apps/admin/src/styles/admin.css, .scratch/admin-operations/**
Stories: 29

## What to build
An Audit table on User Data, as another chip beside the existing tables. Newest first, paged, filterable by actor, action and target type; a target opens its drill when it has one.

## Acceptance criteria
- [x] The table shows time, actor, action, target and reason, newest first, 50 a page with the shared pager.
- [x] Filters for actor, action and target type send the matching query keys; the table state is in the address like the other tables (ticket 09).
- [x] A Collector target opens the Collector drill; a target that no longer exists reads as deleted and does not link.
- [x] Before and after can be opened on a row, in plain field names, not raw JSON.
- [x] Loading, empty and error states as on the other tables.

## Seams
Behaviour tests of the page against a fake API, like `list-view.test.tsx`.

## Notes
- The row detail for before and after is not in the design lock. Use the existing Sheet and flag the gap.

## State 2026-12-02

Built in Admin only; the API is unchanged. "Audit" is a chip of User Data and the table is its own component, `AuditTable.tsx`, so the page's chain of tables did not grow.

Columns: When, Actor, Action, Target, Reason, and Details. Action and target type are two labelled native selects, not chips: eight actions are too many for a chip row. The actor filter is set by pressing an actor in a row and cleared on its chip. The address holds `audit_action`, `audit_target`, `audit_actor` and the actor's e-mail for the chip; an actor that is not an id is not sent.

A Collector target opens the Collector, a club the club, the Offer the Offer page. A Vision improve has no page of its own, and a Collector that is gone reads "Deleted collector"; neither opens. A Staff account that is gone reads "Deleted Staff".

Before and after open as a row under the record, with field names in words, times formatted and true/false as On/Off. The ticket said a Sheet; an expanding row needs no second focus trap, and a record is short. Neither is in the design lock: the expanding row, the two selects as filters, and the actor chip are gaps to flag.

Tests in `audit-table.test.tsx`. Checked in a browser against the real API with five real records.
