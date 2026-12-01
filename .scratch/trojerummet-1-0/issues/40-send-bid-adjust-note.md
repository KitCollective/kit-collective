# 40 · Send bid: adjust chips and a note with the bid

Status: landed on development
Milestone: 4 · Søg, bud og indbakke
Blocked by: 23, 25
write-scope: apps/mobile/app/(tabs)/search/send-bid/**, apps/mobile/src/search/**, apps/mobile/src/inbox/**, apps/mobile/src/ui/**, apps/mobile/src/locales/**, apps/api/src/collection/**, packages/api-contract/src/collection/**

Runs one at a time with 38, 39 and 41 (all touch `apps/api/src/collection` or `apps/mobile/src/inbox`).

## Boards (Paper page 20)
- Søg · Send bud · Justér og besked (approved 2026-12-01; replaces 08 Send bud)

## What to build
Send bud as `docs/design-system.md`, Trøjerummet 5 → Changes 2026-12-01, second set, describes it: three chips under the amount, **− 50**, **+ 50**, **+ 100**, that change the typed amount, and one row for an optional Bid note (`CONTEXT.md` → Bid) with **Ret**.

The chips are `Button` `compact` (added by ticket 37; whoever lands first adds it). They are a mobile-only change. The note is new behaviour: it is stored on the bid, is at most 280 characters, and is written in a sheet (all decided, below).

## The chips: what is and is not decided
Today the request is `amountDkk`, a whole number of at least 1, with no highest amount (`collectionSendBidRequestSchema`). There is no minimum bid above 1 kr and no rule tied to the jersey.

Proposed, for Nicklas to confirm:
- An empty amount counts as 0: **+ 50** gives 50, **+ 100** gives 100.
- **− 50** is disabled when the result would be under 1 (an amount of 50 or less, or empty). It never gives 0 or a negative amount, and it does not jump to 1.
- No ceiling exists, so the plus chips have none. Ticket 23 already lists "an upper limit" as open; if one is set, a plus chip that would pass it is disabled. The amount must stay on one line whatever its length; how it shrinks is not drawn.
- The steps are fixed at 50, 50 and 100 whatever the amount. They are a proposal on the board.

## Where the Bid note lives: decided 2026-12-01 (Nicklas)
On the bid itself. A Bid is one row in `conversation_message` with `kind` `bid`; its `body` column is empty for a bid today and now holds the Bid note. The other option, a text message of its own sent beside the bid, was turned down.

What follows from it:
- No migration. The send-bid request gains an optional Bid note; the conversation response already allows `text` on any message.
- One write: the bid and its note cannot be separated, and a failed send loses neither or both.
- One notification, for the bid. The note raises none of its own and is not counted as an unread message.
- The note cannot be answered or reported apart from the bid.
- The conversation's latest event stays the bid, so the row under Samtaler reads as today ("Dit bud på n kr afventer svar").
- The `BidCard` shows the note; no `ChatBubble` is added for it.

## Also decided 2026-12-01 (Nicklas)
- **The longest note is 280 characters.** A longer one is refused by the API and cannot be typed in the app.
- **Ret opens a `Sheet` with one text field and the normal text keyboard.** The number pad returns when the sheet closes. The sheet is not drawn; it follows `Sheet` `form`.
- **An empty note is no note**: a note that is empty or only spaces is stored as nothing, and the bid is sent as a bid without a note.

## Defaults that stand until Nicklas says otherwise
- **Where the note shows**: on the `BidCard` only (its look there is not drawn: `body` text under the amount is the proposal). The grouped Indbakke row, push and mail speak about the bid as today and do not quote the note.
- **The chip steps** and the rule for **− 50**, above.

Nothing blocks this ticket except the tickets it is blocked by. The note on the `BidCard` and the sheet are built without a board: show both to Nicklas with the evidence.

## Acceptance criteria
- [ ] The three chips change the amount by 50, 50 and 100 kr; typing and chips can be mixed; the button text follows the amount.
- [ ] **− 50** cannot take the amount under 1 kr; the rule chosen above is tested as a pure function for empty, 1, 49, 50, 51 and a large amount.
- [ ] The chips have a 44 hit target and say what they do to a screen reader ("Træk 50 kr fra", "Læg 50 kr til", "Læg 100 kr til"; wording proposed).
- [ ] A bid can be sent without a note, as today.
- [ ] A note written with the bid is stored on that bid in the same write, reaches the owner on its `BidCard`, and is covered at the HTTP contract.
- [ ] A bid with a note adds no message of its own, raises one notification, and leaves the bid as the conversation's latest event.
- [ ] A failed send keeps the amount and the note, and the same button retries.
- [ ] A note of 280 characters is accepted and one of 281 is refused at the HTTP contract; the sheet's field cannot hold more than 280. A blocked or private target refuses the bid as today.
- [ ] A note that is empty or only spaces is stored as nothing, and the bid shows no note.
- [ ] **Ret** opens the sheet with the text keyboard; closing it brings the number pad back with the amount unchanged.
- [ ] Every string comes from the locale files.

## Not drawn
Dark mode. Large text (three chips in one row; the note on one line). The note row when empty. What **Ret** opens, and how the text keyboard and the number pad take turns. A long note (the row shows one line). The note on the `BidCard`, in the owner's Indbakke and in push or mail. The amount at many digits. A disabled chip. "Søg · Send bud · Uden beløb" and "Søg · Send bud · Fejlede" were drawn without chips or a note. The amount is drawn at 88 and the season at 28: neither is a type role (see the lock's Open lists). English.
