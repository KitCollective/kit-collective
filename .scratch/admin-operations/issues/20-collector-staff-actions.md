# 20 · The Collector drill shows the Staff actions on that Collector

Status: merged on development 2026-12-02
Blocked by: 14
write-scope: apps/admin/src/pages/CollectorUserDrillPage.tsx, apps/admin/src/pages/**, apps/admin/src/components/**, .scratch/admin-operations/**
Stories: 30

## What to build
A Staff actions section on the Collector drill, read from `GET /v1/admin/audit` filtered to that Collector as target.

## Acceptance criteria
- [x] The section lists that Collector's records, newest first, with time, actor, action and reason, and pages past 50.
- [x] After an action on the page (Comp, role, revoke), the section shows the new record without a reload.
- [x] A Collector with no records says so; a failed read says it could not be loaded and does not hide the rest of the page.

## Seams
Behaviour tests of the page against a fake API.

## State 2026-12-02

Built in Admin only. A "Staff actions" section under Auth events, its own component `CollectorStaffActions.tsx`, reads `GET /v1/admin/audit` with this Collector as target: When, Actor, Action, Reason. A Staff account that is gone reads "Deleted Staff".

It counts its own pages, so it does not move the jerseys' page in the address; the pager shows past one page and stays while the next page loads. A Comp, a role change or a revoke reads the section again; a revoke also reads the Auth events again, so "Sessions ended by Staff" shows at once. While the section reads again it shows its loading row.

A failed read says "Could not be loaded." in the section and is not added to the page's banner, so the rest of the page stays.

The older test that a role change does not read the Collector again now also expects the audit read.

Tests in `collector-staff-actions.test.tsx`. Checked in a browser against the real API: a Comp and a revoke showed in the section and in Auth events without a reload.
