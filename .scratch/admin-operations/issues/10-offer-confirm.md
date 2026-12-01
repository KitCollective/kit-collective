# 10 · Saving the Offer asks first

Status: draft
Blocked by: 08
write-scope: apps/admin/src/pages/OfferDrillPage.tsx, apps/admin/src/components/ConfirmSheet.tsx
Stories: 20

## What to build
Saving opens the confirm Sheet with old and new values for what changed; a success Banner follows.

## Acceptance criteria
- [ ] Save is disabled when nothing changed.
- [ ] The Sheet lists only changed fields, old and new; Cancel changes nothing.
- [ ] Success shows a Banner; a failure keeps the edits and shows the message.

## Seams
Behaviour test of the page with a fake API.
