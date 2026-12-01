# 41 · Inbox: one waiting row per jersey

Status: needs-decision
Milestone: 4 · Søg, bud og indbakke
Blocked by: 24, 25
write-scope: apps/mobile/app/(tabs)/inbox/**, apps/mobile/src/inbox/**, apps/mobile/src/ui/**, apps/mobile/src/locales/**

Runs one at a time with 40 (both touch `apps/mobile/src/inbox`).

## Boards (Paper page 20)
- Indbakke · Venter · Én række pr. trøje (approved 2026-12-01; replaces 09 Indbakke)
- Forslag · Indbakke · Bud på én trøje (drawn after the decision of 2026-12-01; the screen a grouped row opens)

## What to build
**Venter på dit svar** as `docs/design-system.md`, Trøjerummet 5 → Changes 2026-12-01, second set, describes it: one `ThreadRow` `jerseyBids` per jersey, with the thumb, "club season, type", "2 bud, højest fra *handle*" or "1 bud fra *handle*", and the highest amount on the `attention` underline. **Samtaler** is unchanged.

A grouped row opens a new screen, **the bids on one jersey** (lock: "Indbakke: the bids on one jersey"): the jersey summary on top as on Send bud, then one row per waiting bid with the Collector, the amount and the time, highest first. A tap on a bid opens the conversation with that Collector, where accepting and declining happen as today. The list has no accept or decline control.

## What the API gives today: grouping is a client change
`GET` Indbakke returns `waiting`, one entry per incoming pending bid, newest first and not capped: `userJerseyId`, `bidderHandle`, `amountDkk`, `createdAt`, the jersey's club, season and type, and `thumbUrl` (`collectionWaitingBidSchema`). That is everything the row shows, so the rows can be grouped by `userJerseyId` in `src/inbox/inbox-view-model.ts` with no API or contract change.

Three things to hold on to:
- A bidder can have only one pending bid on a jersey (the API refuses a second), so "n bud" is also n Collectors.
- `userJerseyId` is null once the jersey is deleted. Such bids cannot be grouped by id; each stays a row of its own unless they are grouped by the stored club, season and type.
- If the list is ever capped or paged, the count and the highest amount must come from the API instead.

Indbakke can already be filtered to one jersey (`?jerseyId`, `filterInboxByJersey`, opened from the own jersey's bid row). The new screen takes over that job for waiting bids; the same entries, filtered by `userJerseyId` and sorted by `amountDkk`, give its rows with no API change.

What the board draws that the entries do not carry: the bidder's **city** ("Odense, i dag") and the bidder's **avatar**. `collectionWaitingBidSchema` has neither. Showing them is an API and contract change in `apps/api/src/collection` and `packages/api-contract/src/collection`, outside this write-scope; without them the row shows the Handle's initial and the time only.

## Decided 2026-12-01 (Nicklas)
A grouped row opens a screen for that jersey: the summary as on Send bud, then one row per bid with Collector, amount and time, highest first. Tapping a bid opens the conversation. No accept or decline on the list.

## Still open (Nicklas)
1. **The board "Forslag · Indbakke · Bud på én trøje"** was drawn after the decision and is still named a proposal. It adds things the decision did not name: the bidder's city and avatar on each row (not in the API today, see above), the line **Din trøje** and "stand 8" in the summary, the title **Bud** and the heading "*n* bud venter på dit svar". Approve the board, and say whether city and avatar are worth the API change. **This keeps the ticket at `needs-decision`.**
2. **Order between jerseys.** Not drawn. Today's order is newest bid first; by highest amount is the other reading.
3. **When the highest bid is answered.** A bid cannot be withdrawn today. Declining it leaves the next highest on the row; accepting it declines the rest and the row goes. Confirm, and say whether the row should show that it changed.
4. **Two equal highest bids**: whose Handle the row names, and which comes first on the list (proposed: the earlier bid).
5. **Unread.** Not drawn. Today a waiting row has no unread mark; unread lives under Samtaler.
6. **A jersey with one bid**: the row opens the list like any other, or goes straight to the conversation (proposed: the list, so a row always opens the same thing).
7. **The time on the grouped row and the count beside the heading**, which ticket 24 kept from the older lock: the board has neither. Keep or drop.
8. **The amount's type**: drawn Saira Extra Condensed 800 at 30/32, the open mid-size condensed print (ticket 24 uses `seasonSm`, which stays until a role is decided).

Points 2 to 8 have today's behaviour or a proposal to fall back on.

## Acceptance criteria
- [ ] Bids on the same jersey are one row; bids on different jerseys are separate rows; grouping is tested as a pure function.
- [ ] The row reads "1 bud fra *handle*" for one bid and "n bud, højest fra *handle*" for more, and shows the highest amount with "kr".
- [ ] The row's spoken name holds the jersey, the number of bids, the highest amount and who gave it.
- [ ] A bid on a deleted jersey still shows, from its snapshot, with no thumb.
- [ ] Answering a bid updates the row: the count falls, the highest amount is recomputed, and the row goes when no bid waits.
- [ ] A blocked Collector's bids are not counted (the API already leaves them out).
- [ ] The section is hidden when nothing waits; Samtaler, empty and loading are as ticket 24 built them.
- [ ] A grouped row opens the bids on that jersey: the summary, the heading with the count, and one row per waiting bid, highest amount first; sorting is tested as a pure function.
- [ ] A bid row opens the conversation with that Collector; the list has no accept or decline control.
- [ ] Answering a bid in the conversation and going back updates the list and the grouped row; when the last bid is answered the screen does not stay empty (what it shows is not drawn: go back to Indbakke).
- [ ] The own jersey's bid row opens the same screen for that jersey.
- [ ] Every string comes from the locale files, with singular and plural.

## Not drawn
On the bids screen: one bid only, the last bid answered, a deleted jersey, loading and error, a long Handle beside the amount. Order between jerseys. The highest bid answered. Unread. Dark mode. Large text (a long club name beside the amount: which one gives way). A five-digit amount. Many waiting jerseys. A deleted jersey's row. Loading and empty are drawn only in the old composition ("Indbakke · Liste · Indlæser", "Indbakke · Liste · Tom"). The wide layout. English.
