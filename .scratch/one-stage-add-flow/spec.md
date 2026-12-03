# Ét flow: one stage for adding jerseys

Feature spec for the add flow in `apps/mobile`. Design lock: `docs/design-system.md`, Trøjerummet 6 → **Revision 2026-12-03 · Ét flow**. It supersedes "Bulk add while Vision works" and "Fra bunke til trøjer" there. Domain nouns: `CONTEXT.md`.

Visual and motion evidence:
- Storyboard "Storyboard · Ét flow · v2 · med reaktioner", Paper file KitCollective App, page "20 Trøjerummet 2.0".
- Prototype https://claude.ai/artifact/BZA3hSn673ANmtTVhY1Qyj, version 7. Its timings and choreography are the contract; its web implementation (WAAPI, animated `width`/`height`) is not.
- Research, market comparison and the review against the animation skills: `.scratch/Research/bulk-flow-motion.md`.

## Problem

Today "Gør fotos klar" and the sorting screen are separate screens, each with its own animation:
- The animations restart at every phase change and get cut off mid-cycle.
- Backend answers arrive in bursts (2 s polls, 4-at-a-time prepare, grouping in chunks of 20) and are shown as they come, so the motion stutters.
- The header has an empty row with only a back button above the title.
- The finished state has no moment and no clear next step.

On device, Nicklas reported that the flow feels glitchy, that phases do not hand over, and that the transition to the end is choppy.

## Solution

One screen, one stage and five beats, as locked in the design system:

1. **Valgt**: the picked photos fly onto one pile.
2. **Gør klar**: the pile breathes, and each photo gets a tick.
3. **Finder og sorterer**: the same pile keeps breathing during grouping, a sheet asks condition and size while the Collector waits, and then the photos fly to stacks.
4. **Læser**: the stacks become rows in place, and the rows resolve where they stand. Loose photos and failed uploads have their own rows. The primary action is "Hæng N trøjer op".
5. **Hængt op**: the Collector's tap saves the ready jerseys. Their photos gather into one stack while the saves run, fan out when the saves answer, and the number counts up to the jerseys actually saved.

Nothing reaches the collection before that tap. Unfinished jerseys and loose photos stay as drafts in the capture session (parked on Samling as "Fortsæt").

A **choreographer** sits between the backend and the screen. The backend fills a queue at its own pace, and the screen empties it at a metered pace. A beat ends only when its backend step is done, its minimum time on screen has passed, and its loop has finished the current cycle.

The header is one row with a back button and one progress bar for the whole flow. Under it are the title and one counter line.

## User stories

1. As a collector, I want my picked photos to fly straight onto a pile after "Sortér", so that I see my own photos being taken in.
2. As a collector, I want the progress bar to never reset between steps, so that I know how far along the whole add is.
3. As a collector, I want the back button beside the progress bar, so that the top of the screen is not an empty row.
4. As a collector, I want back during Vision's work to continue in the background, so that I never lose the work by leaving.
5. As a collector, I want the counters to move evenly, so that numbers never jump or go backwards.
6. As a collector, I want to answer condition and size for most of my jerseys while Vision groups my photos, so that the wait is used and the jerseys can be saved.
7. As a collector, I want my photos to sort into one stack per jersey in front of me, so that I understand what Vision did.
8. As a collector, I want rows to resolve where they stand, one at a time, so that the list never jumps.
9. As a collector, I want a jersey Vision is unsure of to show two or three season suggestions in its row, so that I can fix it without leaving the flow.
10. As a collector, I want nothing saved silently when Vision is unsure, so that I trust the collection.
11. As a collector, I want one action, "Hæng N trøjer op", to save every jersey that is ready, so that only the unfinished ones need my attention.
12. As a collector, I want one clear moment when the jerseys are saved, with how many got up and my best find, so that the add feels finished.
12a. As a collector, I want the number on the finished screen to be what was really saved, so that the moment never claims more than my collection holds.
12b. As a collector, I want "N mangler · gør dem færdige" after the moment, so that I can finish the unsure jerseys one at a time.
12c. As a collector, I want loose photos to stay as "N fotos uden trøje", during reading and after the moment, so that no photo disappears.
12d. As a collector, I want unfinished jerseys and loose photos kept when I leave, so that I can continue from Samling later.
12e. As a collector, I want a jersey that failed to save shown as "kom ikke op · Prøv igen", so that one failure never spoils the rest.
13. As a collector, I want to tap "Se trøjerne" without waiting for the animation, so that the moment never blocks me.
14. As a collector with Reduce Motion on, I want fades and counters instead of movement, so that the flow stays comfortable.
15. As a collector importing 100 photos, I want the screen to keep pace with Vision, so that the animation never makes me wait longer than the work.
16. As a collector, I want a timeout or a failed read to show up as an "Ukendt trøje" row, so that nothing disappears into a toast.

## Slices

Each slice is one PR against `development`. Every slice that touches motion is checked in the simulator frame by frame, and the whole flow is checked once more in a release or TestFlight build (slice 6).

| # | Slice | Depends on | Write scope (globs) |
| --- | --- | --- | --- |
| 1 | **Header row**: the back button and flow-wide progress bar component; back means "Fortsæt i baggrunden" while work runs | none | `apps/mobile/src/capture/*header*`, `apps/mobile/src/capture/prepare-screen.tsx`, `apps/mobile/src/capture/sorting-screen.tsx`, `apps/mobile/tests/capture/*header*` |
| 2 | **Choreographer core** (pure): the queue, the metered counter with a floor that shrinks with volume, the backlog > 6 that lands at once, and the beat gate (backend done + minimum time on screen + cycle boundary). It extends `landingQueue.ts` | none | `apps/mobile/src/capture/stageChoreographer.ts`, `apps/mobile/src/capture/landingQueue.ts`, `apps/mobile/tests/capture/stage*` |
| 3 | **One stage, beats 1–3**: one route renders the stage; pile, arc flights, breathing loop as a Reanimated CSS animation stopped at a cycle boundary, ticks, the condition sheet during grouping, flights to stacks, stack names | 2 | `apps/mobile/app/(capture)/loading.tsx`, `apps/mobile/src/capture/stage-*.tsx`, `apps/mobile/src/capture/prepare-screen.tsx`, `apps/mobile/src/capture/sorting-condition-panel.tsx` |
| 4 | **Beat 4 rows**: stacks become rows in place; in-place resolve (crest 0.9 → 1, 200 ms); doubtful season and kit type suggestions inline with `LinearTransition`; "Ukendt trøje" for failed reads; the "N fotos uden trøje" and failed-upload rows; primary "Hæng N trøjer op" (`canSave`) | 3 | `apps/mobile/src/capture/stage-rows*.tsx`, `apps/mobile/src/capture/sorting-screen.tsx`, `apps/mobile/src/capture/use-landing-queue.ts` |
| 5 | **Beat 5, hang-up**: the tap runs `hangUpJerseys` while the saved jerseys gather; the fan with `dampingRatio 0.8` waits for the saves; the count-up shows the jerseys really saved; "Ældste trøje"; buttons from the fan start ("Se trøjerne", "N mangler · gør dem færdige", "N fotos uden trøje"); "kom ikke op · Prøv igen"; a tap skips to the end. It replaces `hung-up-screen.tsx` for this flow. The session parks as today when left | 4 | `apps/mobile/src/capture/stage-finale*.tsx`, `apps/mobile/src/capture/hung-up-screen.tsx`, `apps/mobile/app/(capture)/overview.tsx`, `apps/mobile/src/capture/hangBatch.ts` |
| 6 | **Haptics, reduce motion and the feel check**: the four haptic moments only; reduced-motion versions of every beat; confirm `CADisableMinimumFrameDurationOnPhone`; release build with 7, 30 and 100 photos; one Device flow | 5 | `apps/mobile/src/kit-theme/haptics-expo.ts`, `apps/mobile/app.json`, `apps/mobile/.maestro/*stage*` |

Slices 1 and 2 can run in parallel. Slices 3 to 6 run in order.

## Proof per slice

- **Logic** (choreographer, metering, beat gate, backlog): vitest tests that call the module, red before and green after (`docs/agents` → verify).
- **Motion:**
  - Values come only from `theme.motion`: no ease-in, one move ≤ 350 ms (≤ 700 ms in beat 5), and only `transform`/`opacity` on the UI thread.
  - `pnpm check:mobile-design-tokens`.
  - A simulator recording checked frame by frame. Say "not verified on device" until slice 6.
- **Large text:** each screen at medium and at AX3, per the large-text rule.

## Out of scope

- The Live Activity for "Fortsæt i baggrunden" (needs a native build). It is a proposal after slice 6.
- Club set progress on the finished screen (needs season master data, Track B).
- The player database.

## Open decisions

- Decided 2026-12-03: nothing saves without the Collector's tap on "Hæng N trøjer op".
- Whether the overview screen (`overview.tsx`) stays as a separate place, or the stage covers it fully. Proposal: the stage covers the fresh import; the overview stays for resuming a parked session until the stage can resume one.
- What "best find" means when no season is known. Proposal: the oldest known season; else a player print; else no highlight.
