# 20 · The Collector drill shows the Staff actions on that Collector

Status: draft
Blocked by: 14
write-scope: apps/admin/src/pages/CollectorUserDrillPage.tsx, apps/admin/src/pages/**, apps/admin/src/components/**
Stories: 30

## What to build
A Staff actions section on the Collector drill, read from `GET /v1/admin/audit` filtered to that Collector as target.

## Acceptance criteria
- [ ] The section lists that Collector's records, newest first, with time, actor, action and reason, and pages past 50.
- [ ] After an action on the page (Comp, role, revoke), the section shows the new record without a reload.
- [ ] A Collector with no records says so; a failed read says it could not be loaded and does not hide the rest of the page.

## Seams
Behaviour tests of the page against a fake API.
