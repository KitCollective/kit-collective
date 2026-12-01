# 01 · Skeleton, headline images, dark and phone

Status: ready
Blocked by: Trøjerummet 26, 29, 32 landed on `development` (branch `claude/trojerummet-notify-26-29-32`; it edits the same template files)
write-scope: apps/api/src/notify/template/**, apps/api/src/notify/assets.ts, apps/api/src/notify/email-assets.controller.ts, apps/api/assets/email/**, apps/api/scripts/** (new folder, for the fixture script)

## Boards (Paper page 09 E-mail)
- 2.0 / 05 Nyt bud, 2.0 / 01 Din kode (light 600)
- 2.0 / Telefon / 05, 2.0 / Telefon / 01 (375)
- 2.0 / Mørk / 05, 2.0 / Mørk / 01 (dark)

Read sizes and colours from the lock (`docs/design-system.md` → Transactional e-mail), not from pictures of the boards.

## What to build
A second renderer beside the current one, for the 2.0 skeleton: Head (lockup, headline image, supporting line), the rail, one slot under the rail, Body (optional jersey row, at most one button, at most one muted line), Footer (reason line, legal sender line). No mail kind moves over in this ticket; the two fixture mails below prove the skeleton.

- **Definition type**: a 2.0 mail definition names its headline by key (one of twelve), never as free text, so a headline cannot carry a variable. It has `subject`, `preheader`, `supportingLine`, the thing under the rail (photo, code, large text with an optional label, price with a side line, grey photo, or nothing), an optional jersey row, an optional button, an optional muted line and the reason line (a string or a function of the data).
- **Colours**: the 2.0 light and dark values from the lock, in a new token file beside the old one. The old `tokens.ts` is not edited.
- **Headline images**: twenty-four PNG files, twelve headlines in light ink and twelve in dark-mode ink, rendered from Saira Extra Condensed 800 uppercase with the drawn line breaks, at 2x of the 72 / 64 size, added to the manifest in `assets.ts` with a version suffix. The `alt` is the headline in one line. The image carries a styled `alt` (size, weight, colour) so a blocked image shows a readable headline. Shown at 72 / 64 on a wide client and at 56 / 50 at phone width.
- **Lockup**: the existing `lockup-{light,dark}.v2.png`, shown 30 high. Not rebuilt from the shield and live text.
- **Live text**: font stacks that name Saira Extra Condensed, Archivo and IBM Plex Sans first and end in system faces. Whether the mail also loads the faces with `@font-face` is this ticket's call; it helps only in clients that allow it, so the fallback must hold on its own.
- **Dark**: `prefers-color-scheme` swaps colours and the light and dark images, as today. The headline image, the lockup and the button must also stay readable in a client that inverts on its own and ignores the dark block.
- **Phone**: the 375 values from the lock through the width query.
- **Text body**: the plain-text version carries the headline, the supporting line, the thing under the rail, the jersey row, the button link, the muted line and the footer.
- **Fixture pages**: a script that writes every 2.0 mail the registry knows, with fixed fixture data, to HTML files (light, dark, 375), so a person can open them in a browser and paste them into a mail client. Tickets 02 to 05 use it for their evidence.

## Acceptance criteria
- [ ] A 2.0 definition renders the five skeleton parts in order, with the rail across the full width and no inset.
- [ ] The headline is an image chosen by key; the type has no way to pass a free-text headline.
- [ ] With every image blocked the mail shows the headline (alt), the supporting line, the thing under the rail when it is text, the button and both footer lines.
- [ ] The light and the dark headline image and lockup swap with the scheme, and only one of each shows in a client that drops the style block.
- [ ] At 375 the head, the photo, the code, the jersey row and the body use the phone values.
- [ ] A mail has at most one button and at most one muted line; the type refuses a second.
- [ ] No identity colour, no mono face, no board or edge image is referenced by the 2.0 renderer.
- [ ] Every caller-supplied string is escaped.
- [ ] The current renderer and all current kinds render byte for byte as before.
- [ ] The fixture script writes the two skeleton fixtures (a jersey mail and a code mail with sample data) in light, dark and 375.

## How it is checked
- Tests in `apps/api/tests/notify-2.test.ts` against the composed HTML and text for each criterion above; the existing mail tests still pass untouched.
- Images blocked: the visible text with every `<img>` removed still holds the headline and the footer; and once by hand in Apple Mail with remote content off.
- Dark mode: the fixture pages in a browser with the dark scheme beside `2.0 / Mørk / 05` and `2.0 / Mørk / 01`; by hand in Apple Mail dark and the Gmail app in dark (which inverts on its own).
- 375px: the fixture pages at 375 beside `2.0 / Telefon / 05` and `2.0 / Telefon / 01`.
- A long club name (fixture **Borussia Mönchengladbach**), a long handle (30 characters) and a five-digit amount (**12500 kr**) in the jersey row at 600 and 375: nothing overlaps, the amount never wraps, the club wraps or shortens. Do this in the fallback face too (the drawn faces switched off).
- The six-digit code at 375 in the fallback face: not clipped, not wrapped.
- Not covered: Outlook for Windows. Say so in the evidence.

## Decisions this ticket brings back to Nicklas (with pictures)
- The fallback sizes for the code, the amount and the price when Saira Extra Condensed is missing (lock → Gaps).
- How a five-digit amount is written (**12500 kr**, **12.500 kr**); the mail follows what the app shows.
- The rail colour: drawn `#CFCFCB` / `#3A3C41`, token `#C9CAC5` / `#37393E`.

## Changed after this ticket was written (decided by Nicklas 2026-12-01)
- The legal sender line is the one word **KitCollective**: no company name, address or CVR, and no placeholder.
- Mail 10 prints no price, and mail 11 shows a bundled image (the neutral wish jersey), not a photo greyed on the server. The slots "price with a side line" and "grey photo" in the definition type are therefore not needed by any mail; a plain bundled image slot covers 11.
- One address will be both From and Reply-To on every mail, but it is not chosen; nothing in this ticket changes for it.
