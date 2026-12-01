# 03 · A failed Take-down changes nothing, and bidders hear about a real one

Status: draft
Blocked by: none
write-scope: apps/api/src/admin/admin-collection.service.ts, apps/api/src/admin/admin.module.ts, apps/api/src/collection/**
Stories: 4, 5

## What to build
When the row transaction fails after the photo bytes were deleted, the bytes are restored. A Take-down that declines pending Bids notifies those bidders as an owner delete does.

## Acceptance criteria
- [ ] A failing row transaction leaves rows and every byte in place and answers 5xx.
- [ ] A failing object delete still restores bytes (existing behaviour).
- [ ] Bidders whose pending Bid was declined get the same mail as on an owner delete; the owner gets the Take-down mail.
- [ ] The bidder mail does not carry the Staff reason.
- [ ] A mail failure never fails the Take-down.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The first commit is the failing test that shows the defect. Recording mailer and the memory object store, with a forced transaction failure.
