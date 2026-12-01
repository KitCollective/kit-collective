# 17 · Bulk: same for all, uncertain ones, fix piles

Status: landed on development
Milestone: 3 · Start og tilføj mange
Blocked by: 16
write-scope: apps/mobile/app/(capture)/**, apps/mobile/src/capture/**

## Boards (Paper page 20)
- Bulk 3 · Overblik, samme for alle
- Bulk 4 · Tjek de usikre
- Bulk 5 · Ret bunker

## What to build
Apply size and condition to a set, ask only about uncertain jerseys with three season buttons, and move a photo by tapping it and then its pile.

## Acceptance criteria
- [x] Size and condition apply in one action and stay the Collector's answer.
- [x] Only uncertain jerseys ask.
- [x] Moving a photo needs no drag.

## State 2026-11-30

**Built**
- Bulk 3: the overview is a grid of jerseys. "Samme for alle" gives size and condition to every unsaved jersey on one tap. "Hæng n trøjer op" saves the jerseys that ask nothing; a failed one stays and a toast offers a retry.
- Bulk 4: a jersey asks with one pill ("Tjek bunke", "Tjek klub", "Tjek sæson", "Tjek type"). An open season gets three season buttons, "Anden sæson", "Ved ikke" and "Spring over". The other questions open Ret bunker or Confirm.
- Bulk 5: tap a photo, then a pile or "+ Lav en ny trøje". "Fortryd" takes back one move at a time.
- Identity reads now run on the overview once the piles have formed, and are saved with each jersey, so Confirm does not read the same photos again.

**Choices not drawn or written down, to confirm**
- "Samme for alle" overwrites a size or condition set on one jersey earlier; the row shows nothing chosen while jerseys differ.
- A jersey in a doubtful pile is not hung up until Ret bunker is closed with "Færdig".
- "Gennemgå n trøjer" and "Gør resten færdig senere" are gone; "Luk" parks the session as before.
- The season buttons start at Vision's guess and go back in time; without a guess they are the three newest.
- After a move, a jersey with a club keeps its facts; one without is read again.
- "Signaturen er også fundet." (Bulk 4) is left out: nothing detects a signature.
- Left for 18: Bulk 6, undo of the batch, and retry of failed uploads as designed there.

**Seen on the iOS 27 simulator** (local API, fixed Vision, eight fixture photos; the cached native binary of ticket 16 with this branch's JavaScript; temporary flows, not committed): the grid with "Tjek bunke" and the loose-photo row, size and condition for all, a photo moved and undone, "Hæng op" saving three, Confirm opening with a saved read, "Tjek sæson", the season check, "Anden sæson", and an answer settling the jersey. The pile pill added during the run was not looked at again with a doubtful pile on screen.

**Not seen**: three season buttons (the local catalog has two seasons; unit tested), "Spring over" and "Ved ikke", "+ Lav en ny trøje", a failed save, offline, dark mode, large Dynamic Type, small phones, screen reader, Android, a physical device.

**Gaps**
- Crests are still initials: the draft carries no crest mark.
- Slice flows `KIT-282` to `KIT-284` expect the old overview rows; they were already stale after 16.
- `docs/design-system.md`, Capture session item 3, still describes the old overview; the Trøjerummet revision wins on `mobile`.

**Outside the write-scope**: new bulk components in `src/ui/**`, copy in `src/locales/da/capture.ts`, `src/drafts/db.ts` (columns `identity_json`, `shared_size`).
