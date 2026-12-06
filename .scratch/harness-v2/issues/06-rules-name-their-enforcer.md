# 06 · Each ratcheted rule names what enforces it

Status: ready
Milestone: 1. Foundation
Blocked by: 05
write-scope: docs/agents/**, docs/adr/**, scripts/**, .claude/rules/**, .scratch/harness-v2/**, .scratch/triage/**
Stories: 8

## What to build

The error-ratcheting document becomes a short table: each rule, what enforces it and one line of why. The principle "tighten only" stays. Incident history moves to ADRs. No rule disappears silently.

## Acceptance criteria

- [ ] The document holds the principle, how a new ratchet is proposed, and the table, and no incident history.
- [ ] A test fails when a row names an enforcer that does not exist.
- [ ] A rule that no check enforces is marked as such in its row; it is not dropped for that.
- [ ] Every claim removed from the old document is listed with where it went. Dropped claims stand in their own list at the top of the pull request.
- [ ] History worth keeping is in new ADRs; old ADRs are not rewritten.
- [ ] Tests and scripts that read the document pass.

## Seams

Script tests under `scripts/tests/`.

## Notes

Risk: medium. A lost rule shows up much later.

Needs you: read the dropped list before merging. Merging it is your yes.
