# 04 · Text mails: 03, 04, 08

Status: needs-decision
Blocked by: 01
write-scope: apps/api/src/notify/kinds/email-changed.ts, apps/api/src/notify/kinds/account-deleted.ts, apps/api/src/notify/kinds/account-copy.ts, apps/api/src/notify/kinds/message-new.ts, apps/api/src/notify/kinds/registry.ts, apps/api/src/notify/mail-event.ts, apps/api/src/notify/message-mail.service.ts

## Boards (Paper page 09 E-mail)
- 2.0 / 03 Din e-mail er ændret, 2.0 / 04 Din konto er slettet, 2.0 / 08 Ny besked
- No phone or dark board: they follow 2.0 / Telefon / 01 and 2.0 / Mørk / 01.

## What to build
Move three text mails to the 2.0 skeleton: one thing in large type under the rail.

- **03**: the label **Ny e-mail** and the masked new address (`mask-email.ts`, as today). No muted line for now: the board's line invites a reply and was taken out on 2026-12-01.
- **04**: nothing under the rail; the body follows it.
- **08**: the message in large type and the button **Svar**. The headline is **NY BESKED**; the sender goes in the supporting line: **Fra *handle*, om *club season*.** The preview line stays **Fra *handle*.** and a message without text shows the approved sentence (**… har sendt et billede.** / **… har sendt en trøje.**), both approved 2026-11-30.
- 08's event has no jersey today (`message-new`: sender, conversation, content). A Conversation is one thread between two collectors, so the club and season exist only when the message can be tied to a jersey.

## Acceptance criteria
- [ ] 03, 04 and 08 render through the 2.0 renderer; the fact row and the grey message block are gone.
- [ ] 03 shows the address masked, never in full, in the HTML and in the text body.
- [ ] 08's headline holds no handle; the handle is in the supporting line and in the subject.
- [ ] 08 escapes the message and the handle.
- [ ] 08 keeps its rule: only when still unread after 15 minutes, once per conversation until opened.
- [ ] 03 and 04 are still sent to a collector who switched every e-mail off; 08 follows the switch for messages.
- [ ] No mail says "reply to this mail": the reply address is decided in principle (one address as From and Reply-To) but does not exist yet. 03 has no muted line.
- [ ] With images blocked the headline (alt) and the large text remain.

## How it is checked
- `tests/notify.test.ts` (03, 04), `tests/account-mails.test.ts` and the message-mail tests, rewritten for the new parts.
- Pictures from the fixture pages beside the three boards; 08 also at 375 and in dark, since no board draws those.
- A long handle (30 characters) in 08's supporting line and subject; a long address in 03 (**a•••@et-meget-langt-domaenenavn.example**) at 600 and 375: it wraps, nothing is clipped.
- A long message in 08 (500 characters) and a one-word message: note what happens and bring the picture back; the board draws two lines only.
- A long club name in 08's supporting line. A five-digit amount does not apply.
- By hand: 08 in Apple Mail (light, dark), Gmail web and the Gmail app in dark. Not covered: Outlook for Windows.

## Needs a decision before it is done
- 03 (decided 2026-12-01: the reply sentence is out until the reply address exists). Still open: whether 03 gets another muted line meanwhile. From and Reply-To need a change in `mailer.adapter.ts` and the SES adapter, outside this ticket's scope.
- 08: the supporting line when the message is not about a jersey.
- 08: how long a message is shown in large type before it is cut.
- The proposal lines of 03 and 04.
