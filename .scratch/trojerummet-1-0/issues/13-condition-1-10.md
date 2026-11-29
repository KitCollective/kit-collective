# 13 · Condition from 1 to 10

Status: ready
Milestone: 3 · Start og tilføj mange
Blocked by: none
write-scope: packages/domain/**, packages/db/**, packages/api-contract/src/**, apps/api/src/**, apps/mobile/src/ui/**, apps/mobile/src/jersey-detail/**, apps/mobile/src/capture/**, CONTEXT.md

## Boards (Paper page 20)
- Egen trøje · Stand

## What to build
Replace new/used/worn with a whole number 1–10 everywhere, and build `ConditionScale`. Existing values migrate: new 10, used 7, worn 4.

## Acceptance criteria
- [ ] Migration is clean on a copy of development and reports the row changes.
- [ ] Contract rejects values outside 1–10.
- [ ] Vision handling and admin accept the new values.
- [ ] The scale can be tapped, dragged and adjusted by screen reader.
