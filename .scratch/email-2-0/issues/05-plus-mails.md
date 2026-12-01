# 05 · Plus mails: 10, 11

Status: needs-decision
Blocked by: 01, and E-mail 1.0 KIT-328 (the trial reminder and expiry mails: no event, definition or trigger exists)
write-scope: apps/api/src/notify/kinds/trial-ending.ts, apps/api/src/notify/kinds/plus-expired.ts, apps/api/src/notify/kinds/registry.ts, apps/api/src/notify/mail-event.ts, apps/api/src/billing/**

## Boards (Paper page 09 E-mail)
- 2.0 / 10 Prøven slutter i morgen, 2.0 / 11 Plus er udløbet
- No phone or dark board.

## What to build
The definitions of the two Plus mails in the 2.0 skeleton. They were never built in the old design, so there is nothing to move. When they are sent stays with KIT-328.

- **10**: no price (decided 2026-12-01): the mail says the trial ends tomorrow and that the price is shown in the app. The button **Fortsæt med Plus**, one muted line. Nothing under the rail until that slot is redrawn. The number of trial days in the supporting line comes from the active offer (`trialDays`).
- **11**: the neutral wish jersey in grey under the rail (decided 2026-12-01; the asset of Trøjerummet ticket 39, exported from Paper and added to the mail's image manifest), the button **Fortsæt med Plus**, one muted line. No image is made on the server.
- Both are always sent (`mail-preference.ts` on the notify branch: `always`; `development` still lists `trial-ending` under `wishMatches`).

## Acceptance criteria
- [ ] 10 prints no price and no amount anywhere: not in the body, the subject, the preheader or the text version.
- [ ] 11 shows the neutral wish jersey as a real image file with alt text; no jersey photo and no club is shown.
- [ ] Both have exactly one button and one muted line, and no jersey row.
- [ ] Both are sent to a collector who switched every e-mail off.
- [ ] With images blocked the headline (alt), the supporting line and the button remain.

## How it is checked
- A test file for the two definitions; the billing tests still pass.
- Pictures from the fixture pages beside the two boards, and at 375 and in dark, since no board draws those.
- The neutral wish jersey at 375 and in dark: it stays visible on its ground.
- A long club name, a long handle and a five-digit amount do not apply.
- By hand: 10 in Apple Mail (light, dark), Gmail web and the Gmail app in dark. Not covered: Outlook for Windows.

## Needs a decision before it can start
- **10** (decided 2026-12-01: no price). Still open: what sits under the rail in its place, and the sentence that says the price is in the app (proposed: "Prisen står i appen." at the end of the muted line).
- **11** (decided 2026-12-01: the neutral wish jersey). Still open: the asset is not exported from Paper yet, and its size and ground in the mail are not drawn.
- The button targets (deep links) for both mails.
- Every line of 10 and 11 is a proposal.
- 11's button was **Fortsæt** in the 2026-10-10 lock and is drawn **Fortsæt med Plus**.
