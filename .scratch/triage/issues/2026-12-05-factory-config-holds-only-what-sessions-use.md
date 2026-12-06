# `factory.config.json` holds only what a session reads

Status: triage
Kind: signal-up
Origin: harness-v2/01

## Why out of scope

harness-v2/01 measures what a ticket loads and changes no instruction. This removal is needed to reach the 30,000-token UI budget in `.scratch/harness-v2/context-budget.md`, and no open ticket covers it.

## Finding

`AGENTS.md` tells every session to read `factory.config.json` first: 3,187 tokens (characters / 4). Of its 12,700 characters, `labels` (3,687) and `checks` (5,685) are most. `labels` defines tracker labels with colours and descriptions, while tickets are now local files with a `Status:` line (ADR-0079).

## Suggested acceptance (optional)

- The file a session is told to read is at most 1,200 tokens; what only scripts read moves where the scripts read it, or the instruction names the keys a session needs.
- Every script that reads a moved key still passes its tests.
