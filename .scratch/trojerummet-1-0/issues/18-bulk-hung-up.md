# 18 · Bulk: hung up, undo and failed uploads

Status: ready
Milestone: 3 · Start og tilføj mange
Blocked by: 17
write-scope: apps/mobile/app/(capture)/**, apps/mobile/src/capture/**, apps/api/src/collection/**, packages/api-contract/src/collection/**

## Boards (Paper page 20)
- Bulk 6 · Hængt op
- 15 Upload fejlede

## What to build
The hung-up moment, undo of the whole batch, and retry of failed uploads without losing the rest.

## Acceptance criteria
- [ ] A saved batch can be undone as one.
- [ ] A failed upload can be retried alone.
- [ ] The motion stays under 700 ms and is a fade with reduce motion.
