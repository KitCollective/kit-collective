# 08 · Samling's draft and offline states

Status: built, not landed
Milestone: 2 · Samling og trøje
Blocked by: 06
write-scope: apps/mobile/src/collection/**, apps/mobile/src/drafts/**, apps/mobile/src/ui/**

## Boards (Paper page 20)
- Samling · Kladde · fortsæt
- System · Samling · Offline-banner (forslag)
- System · Samling · Fejl, prøv igen
- Samling · Henter
- 14 Tom samling

## What to build
Add `Banner` (offline) and the draft-resume row. Loading, empty and error come from 06; check them against these boards.

## Acceptance criteria
- [x] A parked capture can be resumed from Samling.
- [x] Offline shows a banner and keeps what is already loaded.
- [x] Loading, empty and error match the boards.

## State 2026-11-30

Built, not landed. Proven by unit tests and source checks only: **nothing was seen on a simulator or device** (draft row, offline banner, loading, empty and error), and no device flow was run.

- **Offline** means a collection load that got no answer from the API. There is no network listener, so while the banner is up the app asks again every 15 seconds, when it returns to the front, and when Samling opens.
- **Kept offline** is what was loaded since the app started. Nothing is stored on the device, so a cold start without a connection shows the error state with retry. Needs a decision if the collection should survive a restart.
- **A failing API** (an answer with an error) keeps the jerseys without a banner, as before.
- **Resume** covers the parked capture session (Gør resten færdig senere), the only parked capture there is.
- **Checked against the boards**: empty and error from ticket 06 match; loading gained the crest bar's circles (`CrestSkeletonRow`, since `Skeleton` has no 40 pt circle).
- **Not on a board, kept**: the draft row also shows in the empty and error states.
- **Outside the write-scope**: `components/parked-session-row.tsx` replaced by `DraftResumeRow` and deleted, a comment in `session-summary-row.tsx`, two tests in `apps/mobile/tests/`.

