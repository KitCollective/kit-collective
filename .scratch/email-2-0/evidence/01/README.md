# Ticket 01 evidence: skeleton, headline images, dark and phone

Taken 2026-12-01 from the fixture pages (`node apps/api/scripts/write-email-fixtures.mjs`) in a
Chromium browser on macOS, at a 700 wide and a 375 wide window. The photo and the crest are drawn
samples, not a collector's photograph.

Archivo, IBM Plex Sans and Saira Extra Condensed are **not** installed on this machine. So every
picture shows the copy in the system sans (the fallback), and the numerals in Saira Extra
Condensed only because the mail loads that one face itself.

| Picture | What it shows | Beside Paper board |
| --- | --- | --- |
| `jersey-600-light.jpg` | The jersey fixture, light, 600 | `2.0 / 05 Nyt bud` |
| `jersey-600-dark.jpg` | The same, dark | `2.0 / Mørk / 05 Nyt bud` |
| `jersey-375-light.jpg` | The same at 375 | `2.0 / Telefon / 05 Nyt bud` |
| `code-600-light.jpg`, `code-600-dark.jpg` | The code fixture, 600 | `2.0 / 01 Din kode`, `2.0 / Mørk / 01 Din kode` |
| `jersey-long-600-light.jpg`, `jersey-long-375-light.jpg` | Borussia Mönchengladbach, a 30 character handle, 12500 kr | not drawn |
| `jersey-long-375-dark-images-blocked.jpg` | Every image blocked, dark, 375: alt texts and all live text | not drawn |

Measured in the browser (CSS pixels, from the top of the mail), light 600 and 375: every block
starts where the board puts it (lockup 36 / 28, headline text box 94 / 86, rail 290 / 246, photo
420 / 330 high, jersey row 741 / 603, button 828 / 680, 58 high).

The five pictures beside a board were taken after the legal sender line became the one word
**KitCollective**. The other seven are from before that change and still show the old flagged
placeholder as the last line; nothing else in them differs.

## For Nicklas: the numerals when Saira Extra Condensed is missing

The mail cannot know which face a client ends up with, so one size serves both. What was measured
for six digits at the locked sizes (150 at 600, 112 at 375):

| Face the client falls to | Width per digit | Code at 600 | Code at 375 |
| --- | --- | --- | --- |
| Saira Extra Condensed (loaded) | 0.40 em | one row | one row |
| DIN Condensed (Mac, iPhone) | 0.37 em | one row | one row (`code-375-no-saira-system-condensed.jpg`) |
| Arial Narrow (Office, Mac) | 0.46 em | one row | two rows, by 2 px |
| Helvetica Neue Condensed Bold | 0.48 em | one row | two rows |
| Arial, no condensed face at all | 0.56 em | two rows (`code-600-no-condensed-face-arial.jpg`) | two rows (`code-375-no-condensed-face-arial.jpg`) |

Two rows means **482** over **913**: nothing is clipped and a copy still gives six digits. The
code fits on one row in every face measured at 144 (600) and 92 (375) or smaller.

The amount: `jersey-long-375-no-condensed-face-arial.jpg` is the worst case (12500 kr, Arial,
375). The amount stays on one row and the club breaks inside the word.

Roboto Condensed (Android) and Bahnschrift (Windows without Office) could not be measured here.

## Not checked

- No real mail client. Nothing was sent, and nothing was pasted into Apple Mail, Gmail web or the
  Gmail app. Sending is not wired, and the images must be on a public address before a pasted
  page shows them.
- Outlook for Windows: not available on this machine.
- A client that inverts the page on its own (the Gmail app in dark): not seen. The headline and
  the lockup carry their own ground for that case; the result is unverified.
- Whether a client loads the font file: Chromium does. Apple Mail is unverified.
