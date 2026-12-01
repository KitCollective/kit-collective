# 01 · Skeleton, headline images, dark and phone

Status: in-progress: built on branch `claude/email-2-01-skeleton-06e754` (2026-12-01), not pushed, no PR; the by-hand check in real mail clients is outstanding. See "Status of the work" at the end.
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
- [x] A 2.0 definition renders the five skeleton parts in order, with the rail across the full width and no inset.
- [x] The headline is an image chosen by key; the type has no way to pass a free-text headline.
- [x] With every image blocked the mail shows the headline (alt), the supporting line, the thing under the rail when it is text, the button and both footer lines.
- [x] The light and the dark headline image and lockup swap with the scheme, and only one of each shows in a client that drops the style block.
- [x] At 375 the head, the photo, the code, the jersey row and the body use the phone values.
- [x] A mail has at most one button and at most one muted line; the type refuses a second.
- [x] No identity colour, no mono face, no board or edge image is referenced by the 2.0 renderer.
- [x] Every caller-supplied string is escaped.
- [x] The current renderer and all current kinds render byte for byte as before.
- [x] The fixture script writes the two skeleton fixtures (a jersey mail and a code mail with sample data) in light, dark and 375.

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

## Status of the work (2026-12-01)

Built on `origin/development` at a7750a74 (the notification branch landed as PR 554), then levelled with f46c309f, which brought the section above. Evidence: `../evidence/01/`.

The three changes above are built: the footer's second line is the word **KitCollective** (`LEGAL_SENDER_LINE`, no configuration and no placeholder), and the definition type has no price slot and no grey photo slot. The bundled image slot for mail 11 is **not** built: the neutral wish jersey is not exported and its size and ground in a mail are not drawn, so ticket 05 adds the slot with the asset.

**What exists**

- `apps/api/src/notify/template/render-2.ts` (`renderMail2`), `types-2.ts` (`Mail2Definition`), `tokens-2.ts`, `headlines.ts` (the twelve keys, their lines and shown widths), `fixtures-2.ts` (the fixture list and its pages).
- `apps/api/scripts/render-email-assets.mjs` renders the 24 headline images and the two lockups on their ground, and copies the font file. `apps/api/scripts/write-email-fixtures.mjs` writes the fixture pages. Both are described in `apps/api/assets/email/README.md`.
- `apps/api/tests/notify-2.test.ts`: 27 tests, one or more per acceptance criterion.
- The old renderer, its tokens, types and parts, and every mail kind are untouched: `git diff` shows no change in `template/render.ts`, `parts.ts`, `tokens.ts`, `types.ts` or `kinds/`.

**Calls this ticket made** (each is one value to change)

1. The mail loads Saira Extra Condensed 800 with `@font-face` (`LOAD_NUMERAL_FACE` in `tokens-2.ts`); Archivo and IBM Plex Sans are not loaded and fall to the system sans. The font file (89 KB) is served by the asset controller as `font/ttf`.
2. The headline images and the lockup carry their scheme's ground instead of transparency, so they stay readable where a client inverts the page and leaves images alone. The lockup is therefore a new file, `lockup-{light,dark}-ground.v2.png`, made from the pixels of `lockup-{light,dark}.v2.png`; the ticket said to use the existing file. To go back: point `asset.lockup2` at `asset.lockup`.
3. The phone values apply at 480 wide and below (`PHONE_BREAKPOINT`); the old template switched at 600.
4. The footer shows the reason line and the legal sender line only. The support address of the old footer is not drawn in 2.0 and is not shown; `EMAIL_LEGAL_LINE` is not read by the 2.0 renderer.
5. The fallback numeral faces, narrowest first: DIN Condensed, Arial Narrow, Helvetica Neue Condensed Bold, Roboto Condensed (`FONT_NUMERAL`).

**Open, for Nicklas** (not decided here)

- The size of the code and the amount when Saira Extra Condensed is missing. Built at the locked sizes for every face; where the face is too wide the code breaks into two rows of three. Table and pictures in `../evidence/01/README.md`. One value each: `LARGE_NUMERAL`, `JERSEY_ROW.right`.
- Five-digit amounts: the skeleton prints the string it is given. The fixture uses **12500 kr**.
- The rail colour: built as drawn (`#CFCFCB` / `#3A3C41`), one value per scheme in `tokens-2.ts`.
- A club name too long for its row breaks inside a word (`Mönchenglad` / `bach` at 375). Shortening with an ellipsis instead is not drawn.
- Not drawn, built by the same part without new values: the large text (03, 08) at 375 keeps its 600 size. Ticket 04 needs a decision before those mails ship.

**Not checked** (see the evidence file): any real mail client, including the by-hand check in Apple Mail, Gmail web and the Gmail app in dark that this ticket asks for; Outlook for Windows; a client that inverts on its own.
