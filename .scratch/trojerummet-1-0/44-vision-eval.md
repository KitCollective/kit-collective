# 44 · Vision evaluation, 2026-12-02

Companion to `issues/44-vision-season-accuracy.md`. The production model is unchanged; choosing one is Nicklas's decision.

## What changed in the pipeline

1. The identity prompt: dates and codes on neck, wash and size labels are production codes, never seasons; a national team is dated by one year.
2. Once the side is known, a second look chooses among that side's catalog kits (colours, design, manufacturer, sponsor). It replaces the older second look for such shirts. A lock that manufacturer **and** sponsor already read off the shirt is kept.
3. The second look never pre-selects a season on its own certainty. It confirms a season the first look read at 70 or more (rating it above 0.5), or leaves up to three suggestions. The model rated three different seasons 0.95 in the same answer, so its certainty is not usable.
4. A catalog with a gap is not consulted: if the side has no kit of the season the first look mapped, or none within two years of the year it read, the first look stands. The older sponsor-based second look follows the same two-year rule.

## Evaluation set

- **Real photos, 9 shirts** (8 from `.scratch/vision-qa/vision-qa-retest`, 1 Toulouse set from `heic-test-2026-09-21`). Labels are QA visual labels, not Nicklas's; one shirt has no season label.
- **Catalog images, 5 national-team kits** from the `kc-development` bucket (Argentina 2014 home and away, Brazil 2006 away, Algeria 2014 away, Denmark 2024 away). Clean product shots, so easier than phone photos. Report them separately.
- Catalog: a local copy of development.
- **The Germany upload itself was not run.** Its `vision_log` row has no `photo_keys` (the draft was never saved) and nothing in the bucket dates from that day. The catalog has no stored image of any Germany kit. The Germany behaviour is proven only by tests with a stubbed model. Against the real catalog copy, the second look's list for that reading holds 23 kits, including `2014, away, Black / Red / Silver, Hoops`.

## Results

Season columns are over the labelled shirts. "Right" is the exact label; "near" is a season the ground truth also accepts.

| Run | Photos | Side | Kit type | Pre-selected right | Pre-selected near | Pre-selected wrong | Not pre-selected, offered right | Median / max latency | USD per shirt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Before, `gemini-2.5-flash-lite`, 2 runs | real | 18/18 | 14/18 | 8/16 | 2 | 4 | 0 | 4.2 s / 10.0 s | 0.0004 |
| Before, same | catalog | 10/10 | 6/10 | 9/10 | 0 | 0 | 0 | 3.2 s / 5.3 s | 0.0004 |
| After, `gemini-2.5-flash-lite`, 2 runs | real | 18/18 | 13/18 | 10/16 | 2 | 2 | 0 | 2.9 s / 6.6 s | 0.0004 |
| After, same | catalog | 10/10 | 6/10 | 6/10 | 0 | 0 | 2 | 2.5 s / 3.2 s | 0.0003 |
| After, `gemini-3.5-flash-lite`, 1 run | real | 9/9 | 7/9 | 7/8 | 0 | 0 | 0 | 2.4 s / 3.2 s | 0.0027 |
| After, same | catalog | 5/5 | 5/5 | 5/5 | 0 | 0 | 0 | 2.3 s / 2.9 s | 0.0029 |
| After, `gemini-3.8-flash`, 1 run | real | 5/9 | 4/9 | 3/8 | 0 | 1 | 1 | 4.8 s / 18.9 s | 0.003 |
| After, same | catalog | 4/5 | 4/5 | 4/5 | 0 | 0 | 0 | 7.7 s / 15.0 s | 0.006 |

The `3.8-flash` row was measured before the last guard on the older second look; its misses are mostly requests cut off by the 15-second limit, whose cost is not counted.

## Reading the numbers

- On the current model the change mainly removes wrong pre-selections of real shirts (4 to 2) and raises right ones (8 to 10). The sample is small and the model varies between runs.
- Kit type did **not** improve on the current model (14/18 to 13/18 real, 6/10 catalog both).
- On catalog images fewer seasons are pre-selected (9 to 6); two of those moved to a suggestion that holds the right season.
- `gemini-3.5-flash-lite` is clearly better at about the same latency and about 7 times the price. It refuses `reasoning: { enabled: false }`; these runs used `reasoning: { effort: "low" }`, so switching is a small code change plus the model name. One run per shirt: variance not measured.
- `gemini-3.8-flash` does not fit the 15-second limit.
- Total spend for all runs, smoke tests included: about 0.19 USD, plus at most a few cents for the cut-off requests.

## Limits found, not fixed

- Dev catalog coverage is thin: large clubs only from 2025, national teams only some tournaments. Most old club shirts cannot get suggestions.
- A single kit matching manufacturer and sponsor is still locked even from another era (seen: `3.5-flash-lite` run 1, Juventus pre-selected 2026/27). This lock predates the change.
