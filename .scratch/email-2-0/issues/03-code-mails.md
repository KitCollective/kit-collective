# 03 · Code mails: 01, 02

Status: needs-decision
Blocked by: 01
write-scope: apps/api/src/notify/kinds/code.ts, apps/api/src/notify/kinds/email-change-code.ts, apps/api/src/notify/kinds/registry.ts

## Boards (Paper page 09 E-mail)
- 2.0 / 01 Din kode, 2.0 / 02 Bekræft ny e-mail
- 2.0 / Telefon / 01 Din kode, 2.0 / Mørk / 01 Din kode

## What to build
Move the two code mails to the 2.0 skeleton: the code in very large numerals under the rail, no button, one muted line.

- The code is live text in two groups of three. The gap is spacing, not a character: selecting and copying gives six digits, and a screen reader reads six digits.
- The validity in the supporting line comes from `IDENTITY_CODE_EXPIRY_MINUTES`, as today.
- Sending still fails loudly for code mails (`send`, not `trySend`), as today.

## Acceptance criteria
- [ ] 01 and 02 render through the 2.0 renderer; the grey code block and the mono face are gone.
- [ ] The code is text in the HTML, never part of an image, and the copied text is exactly the six digits.
- [ ] The subject leads with the code; the preheader does not hold it.
- [ ] The text body holds the code on its own line.
- [ ] With images blocked the headline (alt), the supporting line and the code remain.
- [ ] Neither mail has a button.
- [ ] The code and the mail body are still written to no log.

## How it is checked
- `tests/notify.test.ts` (01, 02) rewritten for the new parts; `tests/identity.test.ts` and `tests/identity-email-change.test.ts` still pass.
- Pictures from the fixture pages beside the two boards, plus 01 at 375 and in dark.
- The code at 375 in the fallback face: not clipped, not wrapped (lock: "a live line must hold in the fallback face").
- By hand: 01 in Apple Mail (light, dark, and with remote content off), Gmail web and the Gmail app in dark; copy the code from each and paste it into a plain field. Check that Gmail and iOS do not turn the code into a phone-number link. Not covered: Outlook for Windows.
- A long club name, a long handle and a five-digit amount do not apply to these two mails.

## Needs a decision before it is done
- The supporting line, the muted line and the reason line of 01 and 02 are proposals.
