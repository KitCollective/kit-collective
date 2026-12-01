# 25 · Conversation and bid card

Status: landed on development
Milestone: 4 · Søg, bud og indbakke
Blocked by: 24
write-scope: apps/mobile/app/(tabs)/inbox/**, apps/mobile/src/inbox/**

## Boards (Paper page 20)
- 10 Samtale med bud
- Indbakke · Samtale · Ny tråd
- Indbakke · Samtale · Bud accepteret
- Indbakke · Samtale · Dit bud afvist
- Indbakke · Samtale · Besked om en trøje
- Indbakke · Samtale · Besked fejlede
- Indbakke · Samtale · Mere
- Indbakke · Samtale · Blokér, bekræft
- Indbakke · Samlerprofil · sofie.b

## What to build
Restyle the thread, bid card with print, accept and decline, composer and sheets.

## Acceptance criteria
- [x] Accept and decline show their result at once. (`tests/conversation-actions.test.ts`)
- [x] A failed message is visible and retryable: the line above the field says so, the draft stays, Send tries again. (`tests/conversation-actions.test.ts`; the line itself is not seen)
- [x] The seller declining has a state (not drawn): the card says Afvist, with no buttons. (`tests/conversation-actions.test.ts`)

## Not seen

Nothing was run in a simulator or on a device: the thread, Bid card, composer with the keyboard up, More and confirm sheets, the empty thread, the failed message, motion, haptics, dark mode and large text are all unseen. The device flows were not run; their testIDs and spoken names are unchanged.

## Not built

- `Indbakke · Samlerprofil · sofie.b`: the screen is `app/(tabs)/search/peer/[handle].tsx`, outside this write-scope (ticket 21 owns the Samlerprofil). More still opens it.

## Where the build differs from the boards, and gaps

- Bid card photo: the contract only gives the jersey's first showcase photo (`grid` size). The board shows the back with the print; showing that needs the API.
- Bid card amount: `numberXl` (52); the board draws 36. Jersey title sits above the "byder på" line, with type and size (kept from the lock) under it.
- The seller's declined card says "Afvist", like the bidder's; no system line is written.
- Kept from the current lock though the boards leave them out: bubble time (now below the bubble), Mere sheet title, the chevrons on Rapportér and Blokér, and "city · n trøjer · Se profil" on the profile row.
- Dates now read I dag and I går, as drawn.
- Attach icon is the image icon (one board draws a camera).
- "Samtalen er rapporteret" still uses the old toast host's default look (`components/toast-config` is outside this scope).
- Thread loading and load failure are not drawn: spinner, and text with Back.
- The Inbox stack and the place pager still paint the old theme's canvas behind the screens (differs in dark).

## Shared components

- `Button` has no spoken name of its own, so the Bid card draws its buttons from `buttonStyle`.
- `IconButton` has no disabled state, so Send is built in the composer.
- `ListRow` has no action variant without a chevron, and its inset doubles inside a `Sheet`.
- `JerseyPhoto` is 4:5 only; the Bid card crops it in its own frame.
- `DrillHeader` has no avatar slot, so the thread header is its own.

## Left behind

- `components/conversation-view.tsx` is restyled in place (the device-flow planner's test names the path).
- `components/bid-card-amount.ts` is unused apart from its own test.
