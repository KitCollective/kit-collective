# 44 · Vision: better season and kit type, and season suggestions

Status: ready
Milestone: 8 · Bekræft og Vision
Blocked by: none
write-scope: apps/api/**, packages/api-contract/**, packages/domain/**

## Evidence
A device upload on 2026-12-02 (three photos, Germany national team): side right (100), season `2011/12` at 70 (wrong), kit type `home` at 100 (wrong). The catalog holds the right kit: Germany `2014`, `away`, black / red / silver. The tag reading `11/13` is a likely source of the season guess. Model: `google/gemini-2.5-flash-lite`.

## What to build
1. Prompt: dates on neck and care labels are production codes, not seasons; national teams use the catalog's year labels.
2. Match against the catalog: with the side known, choose among that side's kits using colours, design and manufacturer, so season and kit type come from a real kit.
3. Return up to three season suggestions in the identity result when the season is not certain.
4. Evaluate on a set of real photos (including this case) before and after; compare at least one stronger model on accuracy, latency and cost, and report the numbers. Changing the model is Nicklas's decision.

## Acceptance criteria
- [ ] The Germany 2014 away case returns `away` and offers `2014`.
- [ ] National team suggestions use year labels.
- [ ] No suggestion is invented: each one is a season with a kit for that side.
- [ ] Before and after accuracy on the evaluation set is reported.
