# The run log refuses local ticket ids

Status: triage
Kind: signal-up
Origin: harness-v2/24

## Why out of scope

harness-v2/24 measures the flow and is read-only. Changing what the run log accepts changes the flow.

## Finding

`scripts/lib/run-log.mjs` accepts an `issue` only in the form `KEY-n`. A ticket named `<effort>/NN` is refused, so no run of a local ticket can be logged, and `scripts/flow-baseline.mjs` has to fall back to session logs and pull request comments for every one of them.

## Suggested acceptance (optional)

- The run log accepts `<effort>/NN`, or the new loop records rounds, tokens and stops in another stated place that the baseline command reads.
