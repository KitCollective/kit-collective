# 05 · Plus mails: 10, 11

Status: needs-decision
Blocked by: 01, and E-mail 1.0 KIT-328 (the trial reminder and expiry mails: no event, definition or trigger exists)
write-scope: apps/api/src/notify/kinds/trial-ending.ts, apps/api/src/notify/kinds/plus-expired.ts, apps/api/src/notify/kinds/registry.ts, apps/api/src/notify/mail-event.ts, apps/api/src/billing/**

## Boards (Paper page 09 E-mail)
- 2.0 / 10 Prøven slutter i morgen, 2.0 / 11 Plus er udløbet
- No phone or dark board.

## What to build
The definitions of the two Plus mails in the 2.0 skeleton. They were never built in the old design, so there is nothing to move. When they are sent stays with KIT-328.

- **10**: the price in very large numerals under the rail with one line beside it, the button **Fortsæt med Plus**, one muted line. The number of trial days in the supporting line comes from the active offer (`trialDays`).
- **11**: the wish's jersey in grey under the rail (600 × 340), the button **Fortsæt med Plus**, one muted line. A mail client cannot desaturate, so the grey image is made on the server.
- Both are always sent (`mail-preference.ts` on the notify branch: `always`; `development` still lists `trial-ending` under `wishMatches`).

## Acceptance criteria
- [ ] 10 shows a price read from the store for the collector's storefront; no price is a constant in the code or the template.
- [ ] 10 is not sent with a price it could not read; it says what it does instead (decision below).
- [ ] 11 shows a grey image that is a real image file, not a style a client may drop.
- [ ] Both have exactly one button and one muted line, and no jersey row.
- [ ] Both are sent to a collector who switched every e-mail off.
- [ ] With images blocked the headline (alt), the supporting line, the price (10) and the button remain.

## How it is checked
- A test file for the two definitions; the billing tests still pass.
- Pictures from the fixture pages beside the two boards, and at 375 and in dark, since no board draws those.
- The price at 375 with the line beside it: the line moves under the price or wraps; nothing is clipped. A three-digit price (**129 kr**) and a price in another currency form (**€4.99**).
- A long club name, a long handle and a five-digit amount do not apply.
- By hand: 10 in Apple Mail (light, dark), Gmail web and the Gmail app in dark. Not covered: Outlook for Windows.

## Needs a decision before it can start
- **Price**: the board shows **39 kr**. The API stores no price; only the app reads the localized price from the store on the device (`apps/mobile/src/premium/store-billing.ts`, `localizedPrice`). Where does the server get it: reported by the app when the trial starts, read from the store's server API, or is 10 drawn without a price?
- **11**: which jersey hangs in grey. A wish names a club or country and a season; it has no photo, and no neutral jersey asset exists.
- The button targets (deep links) for both mails.
- Every line of 10 and 11 is a proposal.
- 11's button was **Fortsæt** in the 2026-10-10 lock and is drawn **Fortsæt med Plus**.
