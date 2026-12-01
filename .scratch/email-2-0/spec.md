# E-mail 2.0: the Trøjerummet mails

Status: tickets written 2026-12-01. Nothing built.
Rules: `docs/design-system.md` → Transactional e-mail (Revision 2026-12-01). That section wins over this file.
Drawings: Paper "KitCollective App", page `09 E-mail`, artboards `2.0 / …`.
Tickets: `issues/README.md`.

## What this effort is

The twelve transactional mails were built to the 2026-10-10 design (E-mail 1.0, `.scratch/email-1-0/spec.md`). Nicklas approved a new design on 2026-12-01. This effort rebuilds how the mails look. It does not change when a mail is sent, to whom, or which switch gates it.

## What changes

- One skeleton for every mail: lockup, headline image, supporting line, rail, one thing under the rail, body, footer.
- Three kinds: jersey mails (05, 06, 07, 09, 12), code mails (01, 02), text mails (03, 04, 08, 10, 11).
- The Trøjerummet colour values in light and dark.
- Gone: the tactical boards, the curved edge, the grey Top, fact rows, boxed blocks, mono type, the KC lockup.

## What the code looks like today (read 2026-12-01, `origin/development` at 110208f6)

- `apps/api/src/notify/template/render.ts` renders every mail from a `MailDefinition` (`template/types.ts`): Top (lockup, headline as live text, board, edge image), Body (parts from `template/parts.ts`: code, jersey, factRows, message, text, note, plus one button), Footer. Table markup, inline light colours, a `prefers-color-scheme` block for dark, a width query for phone.
- `apps/api/src/notify/assets.ts` is the manifest of servable images; `email-assets.controller.ts` serves them from `apps/api/assets/email/` with an immutable cache. A changed image gets a new version suffix.
- Kinds on `development`: 01, 02, 03, 04, 05, 06, 07 (with two variants), 12. Kinds 08 and 09 exist only on the unpushed branch `claude/trojerummet-notify-26-29-32` (Trøjerummet tickets 26, 29, 32), which also makes `footerReason` a function and holds the texts approved 2026-11-30. **Kinds 10 and 11 do not exist anywhere**: `mail-preference.ts` names `trial-ending` and `plus-expired`, but no event, definition or trigger sends them (E-mail 1.0, KIT-328).
- Bid mails 05 to 07 still print `[MANGLER: …]` for the supporting line and preheader.
- Jersey data in a mail event is `club`, `meta` ("type · season") and an optional `photoUrl` built from the collection thumbnail (`collection.service.ts`, `mailJerseyFacts`). There is no crest, no player, no size and no season field of its own.
- A take-down deletes the photo before mail 12 is composed, and the "jersey deleted" variant of 07 has no photo either.
- The mail contract (`mailer.adapter.ts`, `OutboundMail`) has no From and no Reply-To. The SES adapter reads `SES_FROM` and then throws: real sending is not wired. `email-config.ts` supplies the asset base URL, a support address and the legal line, with visible `[MANGLER: …]` placeholders when unset.

## What the existing checks cover

- `apps/api/tests/notify.test.ts`, `bid-mails.test.ts`, `account-mails.test.ts`, `bid-mails-http.test.ts`: vitest assertions on the composed HTML and text (locked words, escaping, alt text, the style block containing a dark and a width query, visible text with `<img>` stripped as a stand-in for blocked images, links).
- `.scratch/email-1-0/evidence/kit-508/`: three pictures of the rendered HTML beside the Paper board (light 600, light 375, dark 600), taken in a browser.
- **Not covered by anything in the repo**: a real mail client. The by-hand check in Apple Mail, Gmail and Outlook that the 1.0 spec asked for left no evidence. No test opens a mail in Gmail (web or app, which ignores `prefers-color-scheme` in places and strips some styles), Outlook for Windows (Word rendering: no `border-radius`, no `background-size`, no web fonts), Outlook.com, Apple Mail or iOS Mail. Because sending is not wired, a client check means pasting or sending the rendered HTML by hand.

## Decisions (Nicklas, 2026-12-01)

1. The twelve headlines are pre-rendered images, light and dark, alt text = the headline. Everything else is live text with a fallback stack. The code is always real text.
2. A headline never contains a variable.
3. Phone and dark are drawn for 05 and 01 only; the rest follow the same parts.

## Open (blocks the ticket named)

| # | Question | Blocks |
| --- | --- | --- |
| 1 | Every Danish line marked *proposal* in the lock's copy table | 02, 03, 04, 05 (each ships only approved lines) |
| 2 | The reply address. Decided 2026-12-01: one address is From and Reply-To on every mail. Not chosen yet (Nicklas creates the mailbox); until then no mail invites a reply, and the reply sentences of 03 and 12 are out | none (a ticket of its own adds From and Reply-To to the mail contract when the address exists) |
| 3 | Mail 10: decided 2026-12-01, it names no price and says the price is shown in the app. Open: what sits under the rail instead | 05 (needs the redrawn slot or a yes to "nothing") |
| 4 | Mail 11: decided 2026-12-01, the neutral wish jersey (the asset of Trøjerummet ticket 39). Open: the export from Paper, and its size and ground in a mail | 05 |
| 5 | Mail 12: decided 2026-12-01, no photo; club, season and type as text. Open: crest, player and size in the row; the operator's reason | 02 |
| 6 | Mail 08: "om *club season*" when the message is not tied to a jersey | 04 |
| 7 | Mail 09: the muted line without a city | 02 |
| 8 | Legal sender line: decided 2026-12-01, just **KitCollective**, no address and no CVR. Flagged, not decided: a registered company may have to add its name, seat and CVR. The support address is still a placeholder | none |
| 9 | Fallback sizes when Saira Extra Condensed is missing; amount format for five digits | 01 proposes with evidence, Nicklas approves |

## Out of scope

When mails are sent, the switches, the outbox, SES wiring, building the triggers for 10 and 11 (E-mail 1.0, KIT-328), English, new mails.
