# 41 · Inbox: one waiting row per jersey

Status: needs-decision
Milestone: 4 · Søg, bud og indbakke
Blocked by: 24, 25
write-scope: apps/mobile/app/(tabs)/inbox/**, apps/mobile/src/inbox/**, apps/mobile/src/ui/**, apps/mobile/src/locales/**

Runs one at a time with 40 (both touch `apps/mobile/src/inbox`).

## Boards (Paper page 20)
- Indbakke · Venter · Én række pr. trøje (approved 2026-12-01; replaces 09 Indbakke)

## What to build
**Venter på dit svar** as `docs/design-system.md`, Trøjerummet 5 → Changes 2026-12-01, second set, describes it: one `ThreadRow` `jerseyBids` per jersey, with the thumb, "club season, type", "2 bud, højest fra *handle*" or "1 bud fra *handle*", and the highest amount on the `attention` underline. **Samtaler** is unchanged.

## What the API gives today: grouping is a client change
`GET` Indbakke returns `waiting`, one entry per incoming pending bid, newest first and not capped: `userJerseyId`, `bidderHandle`, `amountDkk`, `createdAt`, the jersey's club, season and type, and `thumbUrl` (`collectionWaitingBidSchema`). That is everything the row shows, so the rows can be grouped by `userJerseyId` in `src/inbox/inbox-view-model.ts` with no API or contract change.

Three things to hold on to:
- A bidder can have only one pending bid on a jersey (the API refuses a second), so "n bud" is also n Collectors.
- `userJerseyId` is null once the jersey is deleted. Such bids cannot be grouped by id; each stays a row of its own unless they are grouped by the stored club, season and type.
- If the list is ever capped or paged, the count and the highest amount must come from the API instead.

Indbakke can already be filtered to one jersey (`?jerseyId`, `filterInboxByJersey`, opened from the own jersey's bid row). That is the nearest thing to the screen a grouped row opens, but it is not drawn as such.

## Needs decision (Nicklas) before this starts
1. **What a grouped row opens.** Not drawn. Choices: Indbakke filtered to that jersey (exists, in the old look of one row per bid); a new list of the bids on the jersey; or, when there is one bid only, straight to that conversation at the bid.
2. **Order between jerseys.** Not drawn. Today's order is newest bid first; by highest amount is the other reading.
3. **When the highest bid is answered.** A bid cannot be withdrawn today. Declining it leaves the next highest on the row; accepting it declines the rest and the row goes. Confirm, and say whether the row should show that it changed.
4. **Two equal highest bids**: whose Handle the row names (proposed: the earlier bid).
5. **Unread.** Not drawn. Today a waiting row has no unread mark; unread lives under Samtaler.
6. **The time on the row and the count beside the heading**, which ticket 24 kept from the older lock: the board has neither. Keep or drop.
7. **The amount's type**: drawn Saira Extra Condensed 800 at 30/32, the open mid-size condensed print (ticket 24 uses `seasonSm`).

## Acceptance criteria
- [ ] Bids on the same jersey are one row; bids on different jerseys are separate rows; grouping is tested as a pure function.
- [ ] The row reads "1 bud fra *handle*" for one bid and "n bud, højest fra *handle*" for more, and shows the highest amount with "kr".
- [ ] The row's spoken name holds the jersey, the number of bids, the highest amount and who gave it.
- [ ] A bid on a deleted jersey still shows, from its snapshot, with no thumb.
- [ ] Answering a bid updates the row: the count falls, the highest amount is recomputed, and the row goes when no bid waits.
- [ ] A blocked Collector's bids are not counted (the API already leaves them out).
- [ ] The section is hidden when nothing waits; Samtaler, empty and loading are as ticket 24 built them.
- [ ] The row opens what decision 1 names; the own jersey's bid row still opens Indbakke filtered to that jersey.
- [ ] Every string comes from the locale files, with singular and plural.

## Not drawn
The screen a grouped row opens. Order between jerseys. The highest bid answered. Unread. Dark mode. Large text (a long club name beside the amount: which one gives way). A five-digit amount. Many waiting jerseys. A deleted jersey's row. Loading and empty are drawn only in the old composition ("Indbakke · Liste · Indlæser", "Indbakke · Liste · Tom"). The wide layout. English.
