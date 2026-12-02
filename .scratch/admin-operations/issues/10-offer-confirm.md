# 10 · Saving the Offer asks first

Status: merged on development 2026-12-02
Blocked by: 08
write-scope: apps/admin/src/pages/OfferDrillPage.tsx, apps/admin/src/pages/offer-confirm.test.tsx, apps/admin/src/components/ConfirmSheet.tsx, apps/admin/src/styles/admin.css
Stories: 20

## What to build
Saving opens the confirm Sheet with old and new values for what changed; a success Banner follows.

## Acceptance criteria
- [x] Save is disabled when nothing changed.
- [x] The Sheet lists only changed fields, old and new; Cancel changes nothing.
- [x] Success shows a Banner; a failure keeps the edits and shows the message.

## Seams
Behaviour test of the page with a fake API.

## State 2026-12-01

Built. Save opens the confirm Sheet with a Field, Now and After table. The confirm button is primary, not destructive: saving the Offer takes nothing away. The Sheet closes on a failure too, with the message on the page and focus back on Save.

When the Offer cannot be read, the page shows the message and no form; before, it showed an empty form that could be filled in and saved over the live values.

The confirm Sheet no longer runs its focus handling again on every render of its page. Every confirm Sheet gets that.

Not covered: the save sends the whole Offer, so a change another Staff account made after this page was opened is overwritten, and "Now" is the value this page read. That needs a check in the API.

Tests in `offer-confirm.test.tsx`.
