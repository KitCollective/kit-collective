# Re-read the architecture lock only when the diff touches Nest `/v1` or auth

Status: triage
Kind: signal-up
Origin: harness-v2/01

## Why out of scope

harness-v2/01 measures what a ticket loads and changes no instruction. This removal is needed to reach the 30,000-token UI budget in `.scratch/harness-v2/context-budget.md`, and no open ticket covers it.

## Finding

`WORKFLOW.md` step 7 tells every ticket to re-read the diff against the design lock and the architecture lock before `built`. `build/SKILL.md` reads `.scratch/Architecture/tech-stack.md` only when Nest `/v1` or auth changes. So a mobile UI ticket carries the whole architecture lock: 4,729 tokens (characters / 4) of the 85,061 measured.

## Suggested acceptance (optional)

- `WORKFLOW.md` step 7 names the architecture lock under the same condition as `build`: Nest `/v1` or auth in the diff.
- `node scripts/context-budget.mjs` no longer lists `tech-stack.md` for the UI ticket.
