# 41 · Inbox: one waiting row per jersey

Status: in-progress
Milestone: 4 · Søg, bud og indbakke
Blocked by: 24, 25
write-scope: apps/mobile/app/(tabs)/inbox/**, apps/mobile/src/inbox/**, apps/mobile/src/ui/**, apps/mobile/src/locales/**

Runs one at a time with 40 (both touch `apps/mobile/src/inbox`).

## Boards (Paper page 20)
- Indbakke · Venter · Én række pr. trøje (approved 2026-12-01; replaces 09 Indbakke)
- Indbakke · Bud på én trøje (approved 2026-12-01 without the bidder's city and without a profile photo; the screen a grouped row opens)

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

The board draws the bidder's city and a photo circle; both were left out when the board was approved, so no API change is needed: each row shows a letter circle, the Handle, the time of the bid and the amount.

## Decided 2026-12-01 (Nicklas)
A grouped row opens a screen for that jersey: the summary as on Send bud, then one row per bid with Collector, amount and time, highest first. Tapping a bid opens the conversation. No accept or decline on the list.

The board "Indbakke · Bud på én trøje" is approved without the bidder's city and without a profile photo. Amounts on the grouped row and on the list are `seasonMd` 28/30, the new type role.

## Rules that stand until a board says otherwise (decided 2026-12-01)
1. **Order between jerseys**: by newest bid, newest first, as today.
2. **When the highest bid is answered**: declining it leaves the next highest on the row; accepting it declines the rest and the row goes. The row does not show that it changed.
3. **Two equal highest bids**: the earlier bid is named on the row and comes first on the list.
4. **Unread**: a waiting row has no unread mark; unread lives under Samtaler.
5. **A jersey with one bid** opens the list like any other.

Still not decided, and not blocking: **the time on the grouped row and the count beside the heading**, which ticket 24 kept from the older lock and the board does not draw. They stay as built.

Nothing blocks this ticket except the tickets it is blocked by.

## Acceptance criteria
- [ ] Bids on the same jersey are one row; bids on different jerseys are separate rows; grouping is tested as a pure function.
- [ ] The row reads "1 bud fra *handle*" for one bid and "n bud, højest fra *handle*" for more, and shows the highest amount with "kr".
- [ ] The row's spoken name holds the jersey, the number of bids, the highest amount and who gave it.
- [ ] A bid on a deleted jersey still shows, from its snapshot, with no thumb.
- [ ] Answering a bid updates the row: the count falls, the highest amount is recomputed, and the row goes when no bid waits.
- [ ] A blocked Collector's bids are not counted (the API already leaves them out).
- [ ] The section is hidden when nothing waits; Samtaler, empty and loading are as ticket 24 built them.
- [ ] A grouped row opens the bids on that jersey: the summary, the heading with the count, and one row per waiting bid, highest amount first and the earlier of two equal bids first; sorting is tested as a pure function.
- [ ] A bid row shows a letter circle, the Handle, the time of the bid and the amount; no city and no profile photo.
- [ ] A bid row opens the conversation with that Collector; the list has no accept or decline control.
- [ ] Answering a bid in the conversation and going back updates the list and the grouped row; when the last bid is answered the screen does not stay empty (what it shows is not drawn: go back to Indbakke).
- [ ] The own jersey's bid row opens the same screen for that jersey.
- [ ] Every string comes from the locale files, with singular and plural.

## Not drawn
On the bids screen: one bid only, the last bid answered, a deleted jersey, loading and error, a long Handle beside the amount. Order between jerseys. The highest bid answered. Unread. Dark mode. Large text (a long club name beside the amount: which one gives way). A five-digit amount. Many waiting jerseys. A deleted jersey's row. Loading and empty are drawn only in the old composition ("Indbakke · Liste · Indlæser", "Indbakke · Liste · Tom"). The wide layout. English.
