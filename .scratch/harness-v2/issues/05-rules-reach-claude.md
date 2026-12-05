# 05 · Rules reach Claude Code

Status: ready
Milestone: 1. Foundation
Blocked by: 04
write-scope: .claude/**, .cursor/rules/**, scripts/**, docs/agents/**, docs/adr/**, AGENTS.md, WORKFLOW.md, CONTEXT.md, .dockerignore, .scratch/harness-v2/**, .scratch/triage/**
Stories: 6

## What to build

The ten Cursor rules reach Claude Code as rules under `.claude/rules/`; those limited to some paths stay limited. No rule is weakened or disappears silently.

## Acceptance criteria

- [ ] Each of the ten rules is accounted for in a table in the pull request: new place, merged into another rule, enforced by a named check, or dropped. A rule with nothing enforcing it stays as a rule.
- [ ] A new Claude Code session loads the rules without paths at start, and a path-limited rule when a matching file is read. Proof: shown in the pull request.
- [ ] Dropped or reworded claims stand in their own list at the top of the pull request.
- [ ] No file remains in the old rules folder, and no living file names it.
- [ ] Scripts and tests that read the rules or except them from write-scope pass.

## Seams

Script tests under `scripts/tests/`; a fresh Claude Code session.

## Notes

Risk: medium. These rules are not read by Claude Code today, so moving them changes how sessions behave.

Needs you: read the list at the top before merging.
