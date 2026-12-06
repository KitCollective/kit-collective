# Split the device-flows guide so a mobile ticket reads only how to write and run its flow

Status: triage
Kind: signal-up
Origin: harness-v2/01

## Why out of scope

harness-v2/01 measures what a ticket loads and changes no instruction. This removal is needed to reach the 30,000-token UI budget in `.scratch/harness-v2/context-budget.md`, and no open ticket covers it.

## Finding

`WORKFLOW.md` step 6 and `verify/PROOF.md` send every mobile slice to `docs/agents/device-flows.md`: 7,284 tokens (characters / 4). Most of it is for other jobs: run artifacts from the Holdout repo, the approver's Mac, settings, the local API and building the app.

## Suggested acceptance (optional)

- The part a mobile ticket reads (write the slice flow, `testID`, the hosted run, the visual review) is at most 1,000 tokens; the rest is linked from it.
- No text is lost; existing links still lead somewhere.
