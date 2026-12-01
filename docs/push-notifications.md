# Push notifications: what is sent, to whom, and where it leads

Status 2026-11-30: the gate is built; **real delivery is off** and waits until the app is otherwise ready (Nicklas). `proposed` marks anything no ticket, `CONTEXT.md` or `docs/design-system.md` settles yet.

## The gate

Every push goes through `PushGate.send` (`apps/api/src/notify/push/push-gate.service.ts`). One row per kind lives in `push-rules.ts`: switch, duplicate key, words, destination. A push is dropped, silently and without failing the action behind it, when:

1. the recipient did it themself;
2. either Collector has blocked the other;
3. the kind's topic switch is off (`notification_preference.push`);
4. its words are not approved and the sender reaches real phones;
5. the Collector has not said yes to push (`user.push_enabled`, set by the sorting offer or by the first push switch turned on) or no phone is registered;
6. the Collector has had this news before (`push_notice`, keyed per kind).

**App on screen** (`proposed`): the app sets no notification handler, so no push of any kind is shown while it is open, on any screen. Badges and lists carry it. Showing a banner for a message while the Collector is elsewhere would be a new decision.

**Real sending** needs `PUSH_ADAPTER=expo`, an Apple push key in EAS and, for Android, a Firebase project. Without the variable every push goes to a recording fake.

## Pushes

Words in the table are approved only where it says so. `{handle}` is the other Collector, `{jersey}` is club and type · season. No amount and no message text reaches the lock screen (`proposed`, after the e-mail rule that keeps amounts out of subject lines).

| Event | Trigger | To | Switch | Once per | Title / body | Opens | Words |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Sorting done | Grouping finished and no app read it within 10 s | The Collector who sorted | push on only | capture session | Bunkerne er klar / Dine fotos er sorteret. Se dem igennem. | The bulk overview of that session | **approved** |
| New bid | Bid sent | Jersey owner | Bud | bid | Nyt bud på din trøje / {handle} har budt på {jersey}. | Conversation, at that bid | **approved** |
| Bid accepted | Owner accepts | Bidder | Bud | answer | Dit bud er accepteret / {handle} har sagt ja til dit bud på {jersey}. | Conversation, at that bid | **approved** |
| Bid declined | Owner declines | Bidder | Bud | answer | Dit bud er afvist / {jersey} | Send bud on that jersey | **approved** |
| Bid gone to another | Another bid on the jersey accepted | Each other pending bidder | Bud | bid | Dit bud er afvist / Trøjen er gået til en anden samler. | Conversation, at that bid | **approved** (the line is the locked mail line) |
| Bid on a deleted jersey | Owner deletes the jersey | Each pending bidder | Bud | bid | Dit bud er afvist / {jersey} | Conversation, at that bid | **approved** |
| New message | Ordinary message (text, image, jersey) | The other Collector | Beskeder | message | Ny besked fra {handle} / Tryk for at læse og svare. | Conversation, at that message | **approved** |
| Wish match | A jersey is saved or opens for bids and answers a wish; recipient's Plus is live | Wish owner | Match på ønsker | jersey | Din ønskede trøje er dukket op / Tryk for at se trøjen. | That jersey (settled, `CONTEXT.md` Match) | **approved** |
| Favourite opens for bids | A jersey opens for bids | Each Collector who has it as Favorit | Favorit åbner for bud | jersey | En favorit er åben for bud / Tryk for at se trøjen. | That jersey | **approved** |

A push opens the same screen as the mail button about the same thing (`apps/mobile/src/links/mail-link.ts`).

Not pushed for a wish: Matches found while the owner reads their own wishes, and jerseys that were already open before the wish was made.

## Not pushed

| Event | Why | Mail |
| --- | --- | --- |
| Jersey taken down | Only the mail is specified, and it cannot be switched off | 12, sent |
| Trial ends tomorrow, Plus expired | Push is a flagged gap in the design system; nothing schedules either | 10, 11: composed rules only, not sent |
| Login codes, e-mail change, account deleted | Account mail | 01–04, sent |
| Bids declined by a take-down | Nothing tells the bidders today; not specified | none |
| System lines in a Conversation | The bid push above already said it | none |

## Mails that wait

Mail 08 (new message) goes only if the message is still unread 15 minutes later, and at most once per Conversation until it is opened. The wait is a row in `message_mail`, so a restart loses nothing; every API process looks for due rows and claims one before sending (`apps/api/src/notify/message-mail.service.ts`). `MESSAGE_MAIL_DELAY_MS` shortens the wait in tests.

Mail 09 (wish match) goes once per jersey per Collector, claimed in `push_notice` as `mail:wish-match:…`, so a jersey that closes and opens again does not mail twice. With the switch off nothing is claimed.

Mail for bids (05–07) and for messages (08) are two switches; stored choices were copied to both (migration 0064).

## Decided 2026-11-30

All push words in the table, and the mail words that no board draws (footers for bids, messages and a wish without a side, preheaders of mails 08 and 09, the line for a message without text), are approved by Nicklas. There is no master push switch: a push switch stands off until the phone and the Collector have said yes, the first one turned on asks, and `user.push_enabled` records that yes. Real delivery stays off.

## Open questions

1. Messages: one push per message (ticket 26, "send once"), or at most one per conversation until it is opened, as mail 08 does?
2. May a push show while the app is open on another screen?
3. The first-wish permission prompt (`CONTEXT.md`, Match-push prompt) is not built, so a Collector who never sorts in bulk is only asked from Profile.

## Ticket coverage

| Ticket | Covered here | Left |
| --- | --- | --- |
| 19 | Registration, sorting push, push off | A push seen on a phone |
| 26 | Push for new bid, answer and message; bid mails and message mail 08, each behind its own switch, tested over HTTP | A push seen on a phone |
| 29 | Wish match push and mail 09, once per jersey; matching when bids open; the grey-to-colour moment in the app | The moment seen on a phone |
| 32 | Notifikationer with Push and Mail per topic, every switch gating a send, "system push off", favourite-opened push, current choices carried over (migration 0065) | News mail: nothing sends it yet |
