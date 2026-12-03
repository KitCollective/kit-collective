# Opstramning: one top row, Skjoldet tab bar, star condition, even crests, short copy

Feature spec for `apps/mobile` (and one slice in `apps/api` for crests). Design lock: `docs/design-system.md`:
- Trøjerummet 5 → **Revision 2026-12-03 · Opstramning** (top row, condition, size, crests, copy).
- Tab bar → **Revision 2026-12-03 · Skjoldet i midten, kun ikoner**.

Domain nouns: `CONTEXT.md`.

Visual evidence (Paper file KitCollective App, page "20 Trøjerummet 2.0"):
- Board "Forslag · Opstramning · topbarer, faner, stand og mærker (udkast)" (the rules).
- Boards "Opstramning · Søg · Landshold · Danmark", "· Tilføj · Vælg sæson", "· Egen trøje · Stand", "· Tilføj · Detaljer · størrelse og stand", "· Samling" and "· Ønsker · Uden Plus" (the screens redrawn with the rules, in one row under the rules board).

## Problem

A review of every screen on 2026-12-03 found:
- **Four kinds of back button and three title sizes.** On catalog drills, the peer profile, Vælg sæson and most capture screens the button sits alone on a row above the title, which wastes about 60 pt and looks detached.
- **The tab bar** has Søg in the center and text labels. Nicklas wants Samling, shown as the brand mark Skjoldet, in the center and icons only.
- **Tap and swipe feel different**: a swipe slides one page, a tap switches with no motion, and a jump from tab 1 to 3 shows nothing in between.
- **Horizontal content fights the tab swipe** (side chips, Stativet, photo carousels).
- **Condition** is a row of ten 35 pt numbers. **Size** has three different pickers.
- **Crests** look uneven because the mark files carry different transparent margins. Capture and wishlist crests never get their image and show a letter.
- **Root places carry long text** (banners and captions) where a small button would do.

## Solution

As locked:
1. **One top-row rule**:
   - Root places: title plus at most one action.
   - Sub-pages: back, crest 40, title on one row.
   - Screens presented over the tabs: close, title, at most one action on one row.
   - Every back and close is `IconButton` `soft`. Ét flow keeps its own header.
2. **Tab bar**:
   - Order Søg · Indbakke · Samling · Ønsker · Profil. Samling is Skjoldet as a template image.
   - Labels are hidden but kept as accessibility labels.
3. **Tab motion**: a tap moves the overview row like a swipe, and a jump slides straight to the target. Horizontal content wins until its edge.
4. **`ConditionScale`**:
   - Five stars with halves, stored as 1–10. Each star is 44 pt; tap or drag.
   - The number and one word sit under the stars.
   - A selection haptic plays per half step.
5. **`SizeSegment`** is the one size picker.
6. **Crests**: margins are trimmed when marks are stored, and every `Crest` that has a side gets its mark.
7. **Copy as buttons**:
   - The profile prompt becomes a chip, and offline becomes a pill.
   - One caption is removed.
   - Ønsker without Plus is one heading and a button.
   - Empty states are one line and one button.

## User stories

1. As a collector, I want the back button on the same row as the title, so that every page starts at the same height and the button belongs to the page.
2. As a collector, I want one kind of round back and close button, so that I always know what leaves a screen.
3. As a collector, I want my collection in the middle of the tab bar as the KitCollective mark, so that home is where my thumb rests.
4. As a collector, I want a tap on a tab to slide like a swipe, so that the app feels like one place.
5. As a collector, I want to scroll side chips and Stativet without the tab changing under me.
6. As a collector, I want to set condition with stars and see a word for it, so that it is quick and I know what 9 means.
7. As a collector, I want one size picker everywhere.
8. As a collector, I want club and league marks to look the same size, and the real mark instead of a letter while I add jerseys.
9. As a collector, I want short buttons instead of paragraphs on my main screens.
10. As a screen-reader user, I want each icon-only tab and each star value announced in words.

## Slices

Each slice is one PR against `development`. UI slices are checked in the simulator at medium and AX3 text, and the text size is reset after (verify skill).

| # | Slice | Depends on | Write scope (globs) |
| --- | --- | --- | --- |
| 1 | **Sub-page top row**: `DrillHeader` takes an optional crest. Catalog drills (club, national team, kit, player), peer profile, `search/[jerseyId]` loading and not-found, and the season picker move to it; `PageIdentity`'s stacked crest block goes. Remove the unused `DrillHeader` in `profile-ui.tsx` | none | `apps/mobile/src/ui/screen-header*`, `apps/mobile/src/search/catalog-drill-screen.tsx`, `apps/mobile/src/search/page-identity*`, `apps/mobile/app/(tabs)/search/peer/**`, `apps/mobile/app/(tabs)/search/[jerseyId].tsx`, `apps/mobile/src/components/season-picker-overlay.tsx`, `apps/mobile/src/components/profile-ui.tsx`, `apps/mobile/tests/**/*header*` |
| 2 | **Presented-over top row and one button**: one close row for capture screens (overview, check, piles, pick photos, offline, upload failed, camera denied) and `CaptureOverviewHeader`; conversation, se-som-andre, the facet overlay and the foreign-jersey modal use `IconButton` `soft`; the code screen's back moves to the top | none | `apps/mobile/app/(capture)/{overview,check,piles}.tsx`, `apps/mobile/src/capture/{pick-photos,offline-photos,upload-failed,camera-denied}-screen.tsx`, `apps/mobile/src/components/capture-overview-header.tsx`, `apps/mobile/src/inbox/conversation-chrome.tsx`, `apps/mobile/app/(tabs)/profile/se-som-andre.tsx`, `apps/mobile/src/components/facet-picker-overlay.tsx`, `apps/mobile/src/search/foreign-jersey-photos.tsx`, `apps/mobile/src/first-session/code-screen.tsx` |
| 3 | **Tab bar**: new order, our five icons (Skjoldet plus the four custom ones from `.scratch/app-polish/tab-icons/`) as template images, hidden labels with Danish accessibility labels, pager order follows. **Includes a spike first**: can a NativeTabs press be intercepted to drive the pager? Report the answer in the PR | none | `apps/mobile/app/(tabs)/_layout.tsx`, `apps/mobile/src/components/tab-bar-icon*`, `apps/mobile/src/navigation/place-swipe*.ts`, `apps/mobile/assets/brand/*tab*`, `apps/mobile/tests/navigation/**` |
| 4 | **Tap motion and swipe lock**: a tap drives the overview row (if slice 3's spike says yes); jumps slide straight to the target; reduced motion cross-fades; horizontal content (side chips, Stativet, carousels) blocks the pager until its edge. Remove the dead Indbakke inner pager | 3 | `apps/mobile/src/navigation/place-pager*.tsx`, `apps/mobile/src/navigation/place-swipe*.ts*`, `apps/mobile/src/collection/crest-filter-bar.tsx`, `apps/mobile/src/collection/*rail*`, `apps/mobile/tests/navigation/**` |
| 5 | **Star `ConditionScale`**: value mapping (½ star = 1), drag and tap, word per value, selection haptic per half step, adjustable a11y value, reduced motion. Every caller keeps its 1–10 contract | none | `apps/mobile/src/ui/condition-scale*`, `apps/mobile/src/jersey-detail/jersey-condition-scale.tsx`, `apps/mobile/src/locales/{da,en}/jersey-detail.ts`, `apps/mobile/tests/ui/condition-scale*` |
| 6 | **One `SizeSegment`**: first-session details, the own-jersey edit sheet and the wish form use it; Ønsker adds "Alle" first | none | `apps/mobile/src/ui/size-segment*`, `apps/mobile/src/first-session/jersey-details-screen.tsx`, `apps/mobile/src/jersey-detail/jersey-edit-sheets.tsx`, `apps/mobile/src/wishlist/wish-{choices,form-screen}.tsx`, `apps/mobile/tests/ui/size-segment*` |
| 7 | **Crests get their marks (mobile)**: capture and wishlist `Crest`s pass the side's mark URL (pile row, move target, landing jersey, catalog picker, confirm, check, wish row and match, sell page). Drop the unused `crest.xs` | none | `apps/mobile/src/ui/{pile-row,move-target,landing-jersey}.tsx`, `apps/mobile/src/components/{catalog-picker-modal,confirm-data-screen,confirm-identity-block}.tsx`, `apps/mobile/app/(capture)/check.tsx`, `apps/mobile/src/wishlist/{wish-row,wish-match,wishlist-sell-page}.tsx`, `apps/mobile/src/kit-theme/theme.ts` |
| 8 | **Crest trim (API)**: trim transparent margins when a mark is stored, plus a one-off script over existing marks in development (staging and production follow the master-data copy) | none | `apps/api/src/**/*mark*`, `scripts/trim-marks*` |
| 9 | **Copy as buttons**: profile prompt chip, offline pill, remove `budCaption`, Ønsker sell page as one heading and the button, empty states as one line and one button | none | `apps/mobile/src/profile-prompt/**`, `apps/mobile/app/(tabs)/collection/index.tsx`, `apps/mobile/src/wishlist/wishlist-sell-page.tsx`, `apps/mobile/src/locales/{da,en}/{collection,profile-prompt,first-session,wishlist,inbox,search}.ts` |

Slices 1, 2, 3, 5, 6, 7, 8 and 9 can run in parallel; their write scopes do not overlap. Slice 4 waits for 3.

Slice 2 and the Ét flow slices 4–5 both touch `overview.tsx`. Whichever lands second rebases.

## Proof per slice

- **Logic** (star value mapping, word per value, size options, tab order, pager lock rule): vitest tests that call the module, red before and green after.
- **Screens**:
  - `pnpm check:mobile-design-tokens` and `pnpm check:mobile-tab-bar`.
  - A simulator screenshot at medium and AX3 per changed screen, reset to `large` after.
  - Say "not verified visually" where no screenshot was taken.
- **Motion (slice 4, 5)**: values from `theme.motion` only, no ease-in, `transform`/`opacity` on the UI thread. A simulator recording checked frame by frame.
- **API (slice 8)**: a vitest test through the mark-storing service with a padded PNG, run against the issue's own database; the script dry-runs on `kit_mirror` first.

## Out of scope

- Samling 2.1 (its own spec when built).
- The Ét flow stage (its own spec).
- Season master data for the club page (Track B).

## Open decisions

- Decided 2026-12-03: Samling in the center as Skjoldet, icons only (Nicklas).
- Decided 2026-12-03: condition as five stars with halves (Nicklas).
- Decided 2026-12-03: custom tab icons in Skjoldet's language (Nicklas); board "Forslag · Egne ikoner til fanebaren (udkast)".
- If slice 3's spike shows a NativeTabs tap cannot drive the pager, the tap stays native. Nicklas decides whether that is acceptable or whether the bar becomes a custom one.
- Whether crest trim runs only at ingest or also as the one-off script (proposal: both, script once).
