# 11 · Signed jersey and detail photos

Status: built, seen on the simulator
Milestone: 2 · Samling og trøje
Blocked by: 10
write-scope: packages/domain/**, packages/db/**, packages/api-contract/src/**, apps/api/src/collection/**, apps/mobile/src/jersey-detail/**

## Boards (Paper page 20)
- 04 Signeret trøje

## What to build
Optional signed flag, detail photo roles (signature, neck label, badge) and the story shown from the existing notes. Photo roles today are front, back, left, right, other.

## Acceptance criteria
- [x] A jersey can be marked signed and unmarked.
- [x] A close-up can be added for each detail role.
- [x] The story is saved in notes and shown on the page.
- [x] Covered at the HTTP contract.

## Built 2026-11-30
- `user_jersey.signed` (false until set) and the photo roles `signature`, `neck_label`, `badge`, any number of each (`0046_signed_jersey`). Capture still offers its five roles (`PHOTO_ROLES`); stored roles are `USER_JERSEY_PHOTO_ROLES`.
- `PATCH /v1/collection/jerseys/{id}/story` sets `signed` and `notes` (trimmed, at most 1000 characters, empty removes). The owner's jersey carries both; no other Collector gets them.
- Jersey page: the story under the header, the signature close-up large with "Signeret" under it, "Historie · Tilføj", a "Signeret" switch, and under More one row per close-up (the signature once the jersey is marked signed).
- Touched outside the write-scope: `app/(tabs)/collection/[jerseyId].tsx`, `src/api/collection.ts`, `apps/api/tests`, `CONTEXT.md`. No change in `src/ui` or `src/capture`.

## Migration proof
- Copy of development (cached dump of 2026-11-30 04:58): applies cleanly; `report` shows `user_jersey.signed:boolean` added, nothing removed, and the three enum values appear. No jersey rows change (`country` updates are the usual seed step).
- That copy's migration log was clean (46 rows, newest 0045).

## Seen on the simulator 2026-11-30
iPhone 17, iOS 27, light, Test Collector against the local API (commit 9a1a9828; cached native binary `e2037987…` with this commit's JavaScript swapped in).

Seen: the Signeret switch on and off; "Nærbillede af signaturen · Tilføj" on a signed jersey without one; adding the signature from that row and the neck label and badge from More (each stored with its role); the close-up large with "Signeret"; the story sheet, save and the quote under the header; the strip without the signature while signed and with it once unmarked.

Not seen: dark (the app stayed light when the simulator was switched), large text, VoiceOver, the on-screen keyboard over the story sheet, editing or clearing a saved story, a failed save, the ten-photo cap, Android, a real device. No Device flow exists for this ticket and none has run.

Seen once, not reproduced: More stopped opening until the app was restarted, after two taps with no pause between them (More, then a tap while the sheet was still coming up). `Sheet` is unchanged here.

## Before merge or deploy
- A person applies `0046_signed_jersey` to the shared development database. It shares that database with an ingest project that has its own log; check that the log really takes 0046.
- Installed builds older than this one cannot read the owner's jersey list from an API with this change: the contract is strict.

## Gaps and choices to confirm
- Not drawn: how to write the story, how to mark signed, how to add a close-up.
- The story is set in `heading` (17/22); the board draws 22/30 medium, which is no type role.
- The board's caption "Signeret på nummeret" is free text per jersey; there is no field for it, so the caption is "Signeret".
- The close-up is as high as 4:5 of the width (312 at 390), not the 300 drawn.
- The story limit of 1000 characters is a choice.
- Capture's draft has a notes field that Save has never sent (`src/capture`, not touched).
