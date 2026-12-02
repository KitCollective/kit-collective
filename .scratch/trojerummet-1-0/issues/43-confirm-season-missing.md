# 43 · Confirm: season missing, with suggestions

Status: ready
Milestone: 8 · Bekræft og Vision
Blocked by: none (suggestions arrive with 44; until then the no-suggestion form shows)
write-scope: apps/mobile/**, packages/api-contract/**

## Boards (Paper page 20)
Forslag · Bekræft · sæson mangler · B forslag (chosen), · A knap (the no-suggestion form). Rule: `docs/design-system.md`, Confirm and Save → Revision 2026-12-02.

## What to build
The Confirm screen shows the season-missing state of the rule. The identity read model carries zero to three season suggestions; the app renders the strip or the single pill. Also align the **Ret** pill with the board (a small pill, hit target 44 without a larger visible shape).

## Acceptance criteria
- [ ] Side known, season unknown: label **Vision fandt holdet**, no success colour or spark.
- [ ] With suggestions: **Hvilken sæson?**, up to three seasons and **Anden ›**; nothing pre-selected.
- [ ] Without suggestions: **Vælg sæson ›** in the season slot.
- [ ] Choosing a season fills the headline slot and enables **Gem** once size and condition are set.
- [ ] While the season is missing, **Gem** is disabled and reads **Vælg sæson for at gemme**.
- [ ] Side and season both found: unchanged (**Fundet af Vision**).
- [ ] Danish and English copy from the locale files; seen in light, dark and at AX3, or listed as not seen.

## Not covered
A club or national team without a crest shows a letter circle (seen for Germany); check the data separately.
