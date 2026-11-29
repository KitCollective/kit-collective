# 19 · Push delivery and "sorting is done"

Status: ready
Milestone: 4 · Søg, bud og indbakke
Blocked by: 16
write-scope: apps/api/src/notify/**, packages/db/**, packages/api-contract/src/**, apps/mobile/src/**, apps/mobile/app.config.*, apps/mobile/package.json

## What to build
Device registration and a push sender (none found in the code). Milestone 4 (decided by Nicklas, 2026-11-29), so the bulk flow does not wait for push. Needs Apple and Google push keys.

## Acceptance criteria
- [ ] A device registers and unregisters on log out.
- [ ] Sorting done sends one push when the app is closed.
- [ ] A Collector who has push off gets none.
