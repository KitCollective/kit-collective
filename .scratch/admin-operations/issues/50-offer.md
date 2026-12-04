# 50 · The Offer shows what a change touches and asks before it changes

Status: built
Blocked by: 42
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**, apps/api/src/billing/**
Stories: 107, 108

## What to build
The Offer page shows the two store products and the trial as rows (label, value, who changed it last), how many Collectors are on the Offer, and whether store notifications are connected. A change opens the sheet with now and after and a reason.

## Acceptance criteria
- [ ] Each change shows now → after, asks for a reason and writes an audit record with both values; an unchanged value cannot be saved.
- [ ] The count of Collectors on the Offer comes from the API.
- [ ] Store notifications show "Not connected" until Milestone 8 connects them; nothing pretends they are.
- [ ] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
The Offer admin endpoints over HTTP; Admin behaviour tests against a fake API.

## State 2026-12-04

API: `GET /v1/admin/billing/offer/overview` answers the Offer place (`adminOfferSchema` in `packages/api-contract/src/admin/offer.ts`): the Offer, for each of its four fields the newest `offer.changed` record that changed it (who, by id and current e-mail, and when; `null` when none is recorded), the count of Collectors on the Offer, and `storeNotifications`, whose only value is `not_connected` until Milestone 8 widens it. `GET /v1/admin/billing/offer` (the bare Offer) is unchanged.

`PATCH /v1/admin/billing/offer` now takes the four fields and a `reason` (trimmed, 1 to 500 characters, else 400). An Offer that already has those values is 400 ("Nothing to change: the Offer already has these values") and writes nothing; before, it answered 200 with no record. The record holds the before and after of each changed field and the reason. The answer is the Offer place, so the page shows the new "last changed" at once. `adminOfferChangeRequestSchema` replaces `offerPatchRequestSchema` on this route; the old schema stays in `billing/offer.ts`, outside this ticket's write scope.

Collectors on the Offer: Collectors with a live Entitlement whose source is `iap_apple`, `iap_google` or `trial` (no expiry, or one in the future). Comp is not counted: CONTEXT.md calls Comp an Entitlement Staff writes, not something the Offer sells or gives. Nicklas to confirm.

Admin: `/offer` shows the month product, the year product and the trial as rows (label, value in `mono`, who changed it last over the ISO date; the trial row takes the newer of its two fields; "Deleted Staff" when the e-mail is gone; "No change recorded" when none is), and a right rail with Collectors on the Offer and Store notifications as a neutral "Not connected" pill. Change on a row opens the Sheet with that row's field (the trial: its switch and days), now → after of what differs, and a required reason; the confirm ("Change month product") is off until a value differs, the Offer is valid and a reason is written. The description names the count: "The new value is live as soon as you save. 42 Collectors are on the Offer now." Success closes the Sheet and shows the "Offer saved." toast linked to the audit log; a refusal keeps the Sheet open with the message. The old form with Save and Cancel is gone.

Flagged (not covered by the Revision 2026-12-04 lock, so not invented):
- Quick reasons for an Offer change: the lock asks for three per sheet; only moderation reasons are decided (`quick-reasons.ts`). The reason field has no chips until Nicklas picks three.
- The record-page right rail's width is not locked; the page uses a 2:1 split of the content width, one column below 900 px.
- Rows of settings with a trailing Change button are not a locked pattern (Switch rows and the Settings page are deferred to Milestone 8). The page uses hairline rows at the data table's 56 px and header type.
- Whether "Not connected" should be `warning` rather than neutral. Neutral is the default; it does not need action from Staff before Milestone 8.
- What a product id change does to purchases under way: verifying a purchase refuses a product id the live Offer does not name ("Unknown product id"), so an app still showing the old id cannot complete the purchase. The Sheet does not claim either way; worth its own look before a store product is renamed.

Tests: `apps/api/tests/admin-offer.test.ts` (12 new: guards, the empty place, the count, both values and the reason, who changed each field last, the e-mail as it is now, four refusals that change nothing, the refusal's sentence, a Collector caller); `admin-audit-billing.test.ts` and `admin-billing.test.ts` send a reason, and "nothing changes" now expects 400 with no record. `apps/admin/src/pages/offer-confirm.test.tsx` rewritten for the rows and the per-row Sheet (13; every case of the old form kept in the new flow). 36 mutations caught (14 API and contract, 22 Admin); one more (a second `ready` check inside the save) survived because the Sheet already refuses both the disabled button and ⌘↵, so the check was removed.
