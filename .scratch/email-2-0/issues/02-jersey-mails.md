# 02 · Jersey mails: 05, 06, 07, 09, 12

Status: needs-decision
Blocked by: 01
write-scope: apps/api/src/notify/kinds/bid-*.ts, apps/api/src/notify/kinds/wish-match.ts, apps/api/src/notify/kinds/jersey-taken-down.ts, apps/api/src/notify/kinds/registry.ts, apps/api/src/notify/mail-event.ts, apps/api/src/collection/**, apps/api/src/match/**, apps/api/src/admin/admin-collection.service.ts

## Boards (Paper page 09 E-mail)
- 2.0 / 05 Nyt bud, 2.0 / 06 Bud accepteret, 2.0 / 07 Bud afvist, 2.0 / 09 Match på ønske, 2.0 / 12 Din trøje er fjernet
- Phone and dark: 2.0 / Telefon / 05 and 2.0 / Mørk / 05 stand for all five.

## What to build
Move the five jersey mails to the 2.0 skeleton: the jersey's first photo edge to edge under the rail (not in 12, which has no photo since 2026-12-01), then the jersey row (crest, club or national team, "type, player, size") with the amount or the season on the right.

- **Facts**: the mail events carry what the row needs as separate fields: side name, crest URL, type, player (name and number, when the jersey has one), size, season, and the photo URL. Today they carry `club`, `meta` ("type · season") and a thumbnail URL (`collection.service.ts`, `loadBidMailJersey`). The middot line is gone.
- **Photo**: a mail client cannot crop, so the 600 × 420 fill (375 × 330 on a phone) needs a server-made image of the first photo, anchored to the top. The current thumbnail is too small for 600 wide at 2x.
- **Crest**: 48 high, as a PNG a mail client can show (not SVG, not WebP), with the side's name as alt text.
- **Right side**: 05 and 06 the amount with the `attention` underline; 07 the amount muted, no underline; 09 and 12 the season.
- **12**: no photo (decided 2026-12-01). The jersey is named in live text: club or national team, season and type. Nothing hangs under the rail. The mail invites no reply.
- **07 variants**: "went to another collector" keeps its locked supporting line and has no button. "Jersey deleted" has no photo and no approved line.
- **Texts**: reason lines for 05 to 07 and 09, and the preview line of 09, are approved (2026-11-30) and stay. Every other line is a *proposal* in the lock's copy table and ships only when approved; until then it stays `[MANGLER: …]`.

## Acceptance criteria
- [ ] 05, 06, 07, 09 and 12 render through the 2.0 renderer; none uses fact rows, the old jersey part or a board.
- [ ] The row reads "type, player, size" with commas; a jersey without a player shows "type, size".
- [ ] 05 and 06 show the amount with the underline; 07 shows it muted without; 09 and 12 show the season, and a national team shows the year.
- [ ] The amount is never in a subject or a preheader.
- [ ] A jersey without a photo, and the two 07 variants, render without a broken image and without an empty 420-high hole.
- [ ] With images blocked the mail still shows the side's name, the row and the amount or season.
- [ ] 12 has no button, no photo and no sentence that invites a reply; it shows the club or national team, the season and the type as text. 07 "went to another" has no button.
- [ ] The reason lines for 05 to 07 and 09 are the approved 2026-11-30 texts, including 09 without a club or country.
- [ ] Buttons still link to the same targets as today.
- [ ] Covered at the HTTP contract with the recording mailer, as today.

## How it is checked
- `tests/bid-mails.test.ts`, `tests/bid-mails-http.test.ts`, the wish-match and take-down tests, rewritten for the new parts.
- Pictures from the fixture pages beside the five boards, plus 05 at 375 and in dark.
- Images blocked, dark mode and 375: as ticket 01, for 05.
- A long club name (**Borussia Mönchengladbach**), a long player (**Alexander-Arnold 66**), a long handle in the supporting line, and a five-digit amount, at 600 and 375.
- By hand: 05 in Apple Mail (light, dark), Gmail web and the Gmail app in dark. Not covered: Outlook for Windows.

## Needs a decision before it is done
- Mail 12 (decided 2026-12-01: no photo; club, season and type as text; no reply sentence). Still open: whether the crest, the player and the size stay in the row, and whether the operator's reason (shown as **Årsag** today) is shown. The board is not redrawn.
- Mail 09: the muted line names the owner's city; the line when the owner shares no city is not written.
- A jersey with no photo or no crest is not drawn.
- The proposal lines of 05, 06, 07, 09, 12.
