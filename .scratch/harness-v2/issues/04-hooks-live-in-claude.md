# 04 · Hooks live in `.claude/`, at the same strength

Status: in-progress
Milestone: 1. Foundation
Blocked by: 00, 03
write-scope: .claude/**, .cursor/hooks/**, .cursor/hooks.json, .cursor/rules/**, biome.json, oxlint.config.ts, scripts/**, docs/agents/**, factory.config.json, WORKFLOW.md, AGENTS.md, .scratch/harness-v2/**, .scratch/triage/**
Stories: 9

## What to build

The ratchet hooks, their shared code, their list and their tests live under `.claude/hooks/`, and Claude Code runs them from there for every shell it has, PowerShell included. No hook disappears and none becomes more lenient. The protection against deleting or emptying hooks covers the new place and the hook settings. The hooks behave and explain themselves on Windows. The two permission entries for the Linear script leave the settings. The old copies are removed last, by Nicklas.

## Acceptance criteria

- [ ] The new hooks are copies. A temporary parity test shows the same hooks, in the same order, each still denying when it crashes or prints nothing; its output goes in the pull request and the test leaves with the old folder.
- [ ] For a fixed set of allowed and forbidden commands, old and new hooks give the same verdict.
- [ ] Shell commands that delete, move, truncate or overwrite the new hook files, the hook list or the hook settings are denied. Proof: tests.
- [ ] The PowerShell and Windows coverage from ticket 00 holds for the new place: PowerShell forms of deleting, moving and overwriting the new hooks are denied. Proof: the tests from ticket 00, run against the new place.
- [ ] All hook tests pass on Windows and in CI. A denial on Windows shows its reason.
- [ ] Every script, CI suite and write-scope exception that named the old place names the new one.
- [ ] The Linear permission entries are gone from the settings, and no permission is added.
- [ ] In a new Claude Code session on Windows, a harmless command that a hook forbids is denied with its reason.
- [ ] The old hook folder and list are removed from the branch by a command Nicklas runs; the session prints it and does not run or imitate it. The required check is green after that commit.

## Proposed addition, not yet approved

Each known false denial by a hook (a harmless redirect or command read as deleting a test) becomes a parity test case that must be allowed.

## Seams

Hook tests; script tests under `scripts/tests/`.

## Notes

Risk: high. This is the trust root.

Needs you: (1) allow the edits to hooks and settings; (2) run the removal command yourself before merging. The existing hook blocks an agent from doing it, and that is not worked around.
