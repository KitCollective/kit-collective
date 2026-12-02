# 42 · Large text: every screen readable at the largest accessibility size

Status: ready
Milestone: 7 · Engelsk og mørk
Blocked by: none
write-scope: apps/mobile/**, scripts/mobile-style-baseline.json, docs/design-system.md

## Boards (Paper page 20)
None. The rule is `docs/design-system.md`, Trøjerummet 7 → Large text (decided 2026-12-02). Ticket 35's device report (`ticket-35-dark/device-report.md`, screenshots `screens/L01` to `L09`) is the evidence of what is broken.

## What to build
Make the screens obey the Large text rule. In order of damage:
1. **Indbakke rows** (`apps/mobile/src/inbox`): fixed row heights clip titles, bud lines and prices to slivers.
2. **Samling, Søg, Ønsker, Profil**: titles lost or clipped; the shared `src/ui` screen title and header rows use fixed line heights. Samling club names break mid-word; Søg club names truncate to "Brø...".
3. **Send bud**: the − 50 / + 50 / + 100 steps and the note row must stay visible at AX3, and the note sheet must be reachable.
4. **Søg jersey detail**: club name, details and the fact row are gone, and the season runs off the right edge.
5. **The shared Sheet and Log ud**: maximum height, scrolling content, pinned primary action; the title no longer breaks mid-word and **Annuller** is reachable.
6. **Settings**: label and value rows stack ("E-mail" no longer wraps per letter).
7. Two-column grids switch to one column from AX1; capped roles use `maxFontSizeMultiplier` about 1.3.

Add a ratchet that refuses a fixed `height` on a text container outside a short allow-list of icon boxes, if it can be written without false positives; otherwise say why not.

## Acceptance criteria
- [ ] The nine screens of ticket 35's report (Samling, Indbakke, Søg, Ønsker, Profil, Settings, Log ud sheet, Søg jersey detail, Send bud) read at AX3 in light and dark with nothing lost, clipped or cut mid-word; screenshots are attached.
- [ ] Send bud's note sheet can be opened at AX3.
- [ ] A word is never split across lines on these screens.
- [ ] Every other screen the change touches is seen at medium and at AX3, or listed as not seen.
- [ ] A Device flow sets AX3 for at least Indbakke and Send bud.
- [ ] Nothing changes at medium size except where the rule requires it.

## Not covered
Reduce motion (needs a device) and Android font scale (not checked anywhere yet).
