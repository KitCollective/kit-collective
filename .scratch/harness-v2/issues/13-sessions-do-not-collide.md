# 13 · Sessions cannot damage each other

Status: draft
Milestone: 1. Foundation
Blocked by: 04, 12
write-scope: .claude/**, scripts/**, apps/mobile/.maestro/**, .cursor/skills/**, docs/agents/**, .scratch/harness-v2/**, .scratch/triage/**
Stories: 13

## What to build

Several sessions can work on one machine without stopping each other's processes, working in the same worktree or taking each other's simulator.

## Acceptance criteria

- [ ] A command that kills processes by name or pattern is denied in every shell tool, with the permitted way named. Proof: hook tests.
- [ ] A second session that starts building in a worktree another live session holds is stopped before it changes anything. A holder that has ended does not block. Proof: tests.
- [ ] A session cannot shut down or erase a simulator another live session holds. Proof: tests, and a run on the Mac shown in the pull request.
- [ ] Full test suites, mutation runs and simulator runs wait for each other on one machine. The wait ends after a stated limit and names the holder. Proof: tests.
- [ ] Every command denied before is still denied.

## Seams

Hook tests; script tests under `scripts/tests/`; two sessions on the Mac.

## Notes

Risk: high. It adds hooks, which are the trust root.

Needs you: allow the edits to hooks; merge.

Seen in sessions 2026-11-28 to 12-05: a pattern-based kill that stopped another session's server, a simulator shut down while another session used it, two sessions executing in one worktree, and test databases and timeouts failing while several sessions tested at once.

A lock for device runs exists already; extend it rather than adding a second kind.
