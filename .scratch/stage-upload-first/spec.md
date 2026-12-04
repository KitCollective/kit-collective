# Ét flow: upload first, jerseys as they are ready, leave with push

Feature spec for the add stage in `apps/mobile` and its Vision work in `apps/api`. Design lock: `docs/design-system.md`, Trøjerummet 6 → **Revision 2026-12-04 · Ét flow · upload først, løbende trøjer** (on top of "Ét flow, one stage, five beats"). Earlier spec: `.scratch/one-stage-add-flow/spec.md` (all six slices merged). Domain nouns: `CONTEXT.md`.

## Problem

Nicklas tested 104 photos on his iPhone on 2026-12-04:
- **Crash**: the app closed every time the stage moved from "Gør klar" to sorting. First suspected: all grouping thumbs (384 px, base64) inline in one request. Measured cause (PR #670, 114 photos in the simulator): the stage and `Image.prefetch` decoded every photo at full size (~48 MB per 12 MP photo), peak 9.4 GB; the request was only 5.6 MB. Fixed by decoding at display size, peak 1.0 GB.
- **Waiting**: grouping starts only after all photos are prepared, although the server already groups in chunks of 20 (`apps/api/src/vision/vision-grouping-chunks.ts`) with prior groups.
- **No leaving**: preparing runs in the screen; backgrounding stops it, and "Fortsæt i baggrunden" appears only after the server accepted the job. There is a "Bunkerne er klar" push for sorting, none for "ready to approve".
- **Grouping quality**: a front and a back of the same jersey sometimes became two jerseys.
- **Header**: on beats 1–2 the back button sits alone under the progress bar and the title wraps to two lines; the condition sheet uses text buttons.

## Solution

As locked:
1. Photos are made small and uploaded in small batches; no request carries more than one batch.
2. The server groups as soon as 20 are uploaded, batch by batch with prior groups, never re-sorting earlier stacks.
3. A stack is read as soon as it is grouped.
4. Beats hand over early: sorting shows when the first stacks exist, rows when 3 jerseys are read; the rest land through the queue. "Hæng N trøjer op" counts ready jerseys only.
5. Once every photo is uploaded, back becomes "Gå ud – vi giver besked", gated on push permission (a sheet asks first). One push "Dine trøjer er klar · Hæng N op" when everything is read; it opens the stage at beat 4.
6. Grouping keeps fronts and backs together, measured on a fixed test set.
7. A calm header on every beat; short titles; pills in the condition sheet.

## User stories

1. As a collector, I want to add 100+ photos without the app closing.
2. As a collector, I want sorting to start while my photos are still uploading.
3. As a collector, I want to see my first jerseys after a short wait, and the rest as they come.
4. As a collector, I want to hang up the jerseys that are ready without waiting for the rest.
5. As a collector, I want to leave the app once my photos are uploaded and get a message when my jerseys are ready.
6. As a collector, I want the front and the back of the same jersey to end up as one jersey.
7. As a collector, I want the top of the stage to look calm and the same on every step.

## Slices

Each slice is one PR against `development`.

| # | Slice | Depends on | Write scope (globs) |
| --- | --- | --- | --- |
| 1 | **Crash fix** — *done in PR #670 (`9ddbad00`)*: stage photos are decoded at display size (`StagePhoto`, expo-image early resizing) and the full-size prefetch is gone. Mobile only; no API change. Batch upload was not needed for the crash and moves to slice 2. Not yet checked on a real iPhone. | none | `apps/mobile/src/capture/**` |
| 2 | **Upload in batches; server groups as photos arrive**: thumbs are uploaded in small batches as they are prepared and the grouping job references uploaded keys instead of inline base64 (moved from slice 1; contract change only with Nicklas's OK); a grouping job can be opened and appended to; a chunk of 20 runs as soon as it is full (or at the end), with prior groups; partial stacks are saved and polled as today | none | `apps/api/src/vision/**`, `packages/api-contract/src/collection/vision-grouping*`, `apps/mobile/src/capture/{use-confirm-grouping,groupingPrepare,photoPrepare,preparePhotos}*` |
| 3 | **Read per stack, push when ready**: identity read starts per stack as it is grouped; when every stack is read (or failed), one push "Dine trøjer er klar · Hæng N op" (`data.type: "jerseys-ready"`) replaces "Bunkerne er klar" for this flow | 2 | `apps/api/src/vision/**`, `apps/api/src/notify/kinds/push-*`, `apps/api/src/notify/push/**` |
| 4 | **Early handover on the stage**: choreographer rule 4 changes (beat 3 on first stacks, beat 4 at 3 read jerseys); counter "X af N trøjer læst"; "Hæng N trøjer op" counts ready jerseys; late rows land through the queue without reordering | 2 (beat 4 also 3) | `apps/mobile/src/capture/stageChoreographer.ts`, `apps/mobile/src/capture/stage-*.tsx`, `apps/mobile/src/capture/stageBeats.ts`, `apps/mobile/src/locales/{da,en}/capture.ts` (stage keys) |
| 5 | **Leave with push**: back is "Luk" until every photo is uploaded, then "Gå ud – vi giver besked"; without push permission a sheet asks first ("Slå beskeder til" / "Bliv her"); the push opens the stage at beat 4; Samling's "Fortsæt" row says "N klar til at hænge op" | 2, 3 | `apps/mobile/src/capture/stage-header*`, `apps/mobile/src/capture/stage-leave*` (new), `apps/mobile/src/notify/**`, `apps/mobile/src/collection/draft-resume-row*`, `apps/mobile/app/(capture)/**` (deep link only) |
| 6 | **Calm header and pills**: back and progress bar on one row on every beat; short one-line titles ("Gør fotos klar", "Finder trøjer", "Læser trøjer"), numbers in the counter line; "Spring over" and "Sortér selv i stedet" as compact pills | none | `apps/mobile/src/capture/stage-header*`, `apps/mobile/src/capture/sorting-condition-panel.tsx`, `apps/mobile/src/locales/{da,en}/capture.ts` (title keys) |
| 7 | **Fronts and backs together**: Vision grouping compares colours and pattern, sponsor, collar, crest and kit maker, and joins a back with name and number to its front; a fixed test set from Nicklas's photos in `.scratch/vision-qa` with a baseline score; ships only if the share of correct stacks does not drop | none | `apps/api/src/vision/**` (grouping prompt and parsing), `.scratch/vision-qa/**`, `scripts/vision-eval*` |

Order: 2 → (3 and 4 in parallel) → 5 (1 is done). Slices 6 and 7 can run any time. 5 and 6 both touch `stage-header*`; whichever lands second rebases.

## Proof per slice

- **Logic**: vitest red→green at each seam (batching, append, handover rule, leave gate, push trigger).
- **Crash and volume (2, 4)**: simulator runs with 7, 30 and 100 photos; app stays alive; peak memory stays near the 1.0 GB measured after slice 1.
- **Push (3, 5)**: API test that one push is sent once per session when all stacks are read; on the phone, needs a development build (Expo Go has limited push); say "not verified on device" until then.
- **Quality (7)**: the eval score before and after on the same set, in the PR.
- **Screens (4, 5, 6)**: screenshots at large and AX3; motion values only from `theme.motion`.
- Final feel check: release or TestFlight build, 7 / 30 / 100 photos, as the Ét flow lock requires.

## Out of scope

- The Live Activity.
- Background upload while the app is killed (upload runs while the app is open or just backgrounded; leaving is allowed only after upload).

## Open decisions

- Decided 2026-12-04 (Nicklas): push permission is required before leaving; upload first; batches of 20; show jerseys as they are ready.
- "3 read jerseys" for the beat 4 handover: Nicklas said "two or three"; the lock takes 3. Tune after the device test.
- Per-stack read as one call per stack or per grouping batch: decide in slice 3 by cost and latency.
- Thumb size for upload (today 384 px) versus what reading needs: decide in slice 2.
