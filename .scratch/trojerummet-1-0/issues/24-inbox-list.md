# 24 · Inbox list

Status: landed on development
Milestone: 4 · Søg, bud og indbakke
Blocked by: 06
write-scope: apps/mobile/app/(tabs)/inbox/index.tsx, apps/mobile/src/inbox/**, apps/mobile/src/ui/**

## Boards (Paper page 20)
- 09 Indbakke (renamed "Forældet · 09 Indbakke" on 2026-12-01; ticket 41 builds its replacement)
- Indbakke · Liste · Tom
- Indbakke · Liste · Indlæser

## What to build
Bids waiting for you first, then threads.

## Acceptance criteria
- [x] Waiting bids are listed first. (`tests/inbox-list.test.ts`)
- [ ] Empty and loading match the boards. (Built, not seen.)

## Not seen

Nothing was run in a simulator or on a device: the list, the wide layout, the jersey filter chip, empty, loading, dark mode and large text are all unseen. The device flows were not run; their testIDs and spoken row names are unchanged.

## Where the build differs from the board, and gaps

- Empty: the board shows a strip of three jersey photos. An empty Indbakke has no jerseys to show, so it uses the shared `EmptyState` (rail and hangers).
- Thumb: 48 x 60 (the lock's Thread row), not the board's 56 x 72.
- Amount: `seasonSm` (22), as there is no 30 role for the board's size.
- Kept from the current lock though the board leaves them out: the time on a row and the count beside "Venter på dit svar".
- Copy is unchanged ("Dit bud på n kr · Afventer svar"); the board words it without the dot. The jersey line shows the API's season and type.
- Unread snippet has no 500 weight (no such face in the tokens): it is `contentPrimary` plus the dot.
- No locale files yet: copy stays in the screen.
- Shared components: `EmptyState` requires an action, so the two action-less states ("Ingen bud om trøjen", "Vælg en samtale") use `InboxNotice`; `Skeleton` has no circle or thumb shape, so the loading list clips the `tile` shape.
- `src/components/thread-row.tsx` is now only a re-export of `formatThreadTime` for the own jersey page; delete it once that import moves.
