# 18 · Bulk: hung up, undo and failed uploads

Status: landed on development
Milestone: 3 · Start og tilføj mange
Blocked by: 17
write-scope: apps/mobile/app/(capture)/**, apps/mobile/src/capture/**, apps/api/src/collection/**, packages/api-contract/src/collection/**

## Boards (Paper page 20)
- Bulk 6 · Hængt op
- 15 Upload fejlede

## What to build
The hung-up moment, undo of the whole batch, and retry of failed uploads without losing the rest.

## Acceptance criteria
- [x] A saved batch can be undone as one.
- [x] A failed upload can be retried alone.
- [x] The motion stays under 700 ms and is a fade with reduce motion.

## State 2026-11-30

**Built**
- Bulk 6: Hæng op ends on the hung-up screen. Up to eight jerseys drop onto the rail (675 ms for eight; a fade with reduce motion), with Se samlingen, Tag flere and Fortryd ophængningen.
- Undo removes the whole batch with one request, `POST /v1/collection/jerseys/delete-batch`, and puts the jerseys back in the overview with their facts. Each jersey is deleted completely before the next, so a failure is finished by tapping again.
- Board 15: a jersey that did not get up shows its photos. "Prøv de n igen" retries all of them, tapping a photo retries that jersey alone, "Fortsæt med n" goes on with the saved ones. It replaces the old save-failure toast in the overview.
- No migration.

**Choices not drawn or written down, to confirm**
- Tapping a failed photo to retry one jersey is not on the board and has no visible hint.
- With nothing saved, the second button reads "Tilbage til trøjerne"; a refusal that is not a lost connection reads "Det kunne ikke gemmes."
- With jerseys or loose photos left over, "Tag flere" reads "Fortsæt med resten".
- Two to twelve are written out ("Ni nye på stativet"), larger counts are figures.
- A batch is one Hæng op with its retries. Jerseys saved one by one through Confirm are not in it.
- The rail holds eight (design-system.md), not the nine drawn; fewer jerseys sit centred.

**Seen on the iOS 27 simulator** (temporary device, local API, fixed Vision `resolved`, eight fixture photos; cached native binary with this branch's JavaScript, so the old app icon; temporary flows, not committed): the hung-up screen and its motion, the same with reduce motion, undo back to four unsaved jerseys (checked in the local database), the upload-failed screen with the API stopped, one jersey retried alone, the rest retried, and "Tag flere" opening the source sheet.

**Not seen**: more than four jerseys on the rail, "Fortsæt med resten", "Fortsæt med n" and "Tilbage til trøjerne" tapped, a failed undo, haptics, dark mode, large Dynamic Type, small phones, screen reader, Android, a physical device, hosted Device flows.

**Gaps**
- Undo is only offered on the hung-up screen; leaving it, or the app closing, ends the chance.
- Undo removes the jersey's Vision log with it, as a single delete does.
- `FailedPhotos` is a new component that the design lock's component list does not name.

**Outside the write-scope**: `src/ui/**` (`HungUpScene`, `FailedPhotos`), `src/api/collection.ts`, copy in `src/locales/da/capture.ts`.
