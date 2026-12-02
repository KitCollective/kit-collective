# Vision reads with Gemini 3.5 Flash-Lite

Nicklas, 2026-12-02. Status: accepted. Supersedes the model and the "thinking stays off" sentence in ADR-0044. The Google provider pin, `allow_fallbacks: false`, `data_collection: deny` and the Nest-only key in ADR-0044 stand.

## Decision

1. Collector Vision through OpenRouter uses `google/gemini-3.5-flash-lite`.
2. Reasoning is sent as `effort: "low"`. The model refuses a request with reasoning switched off, so `low` is the floor, not a choice to think more.
3. A season or kit type the model gives with confidence 0.85 or more is kept unless the catalog kits or the player's career actually cover it. A missing season stays empty with up to three suggestions.
4. The direct `GEMINI_API_KEY` fallback keeps its own model and is not part of this decision.

## Why

Measured 2026-12-02 on 15 of Nicklas's own jerseys, three runs each (45 runs per variant), labels set by eye before the runs:

| | 2.5 Flash-Lite, old checks | 3.5 Flash-Lite, old checks | 3.5 Flash-Lite, rule 3 |
| --- | --- | --- | --- |
| Season pre-selected right | 19 | 27 | 36 |
| Season pre-selected wrong | 15 | 6 | 0 |

The old checks overwrote correct first answers from a catalog and career data with gaps. Rule 3 with the old model was slightly worse (16 right), because its confidence does not separate right from wrong; that is why the model and the rule change together.

## Cost and limits

- About 0.0023 USD per jersey against 0.0003 before, roughly 7 times more. Median model time about 2.5 s.
- A confidently wrong answer is no longer corrected by the checks.
- The sample is small and was picked among jerseys that could be dated by eye. The 0.85 threshold was chosen on the same 15 jerseys and should be checked on others.
- `z-ai/glm-5.3-flash` read as well and costs about half, but was rate limited, twice as slow and adds new processors of collectors' photos. Not chosen.
