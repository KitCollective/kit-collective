# 11 · Rules, choices and decisions

Status: draft
Milestone: 1. Foundation
Blocked by: 06
write-scope: docs/**, AGENTS.md, WORKFLOW.md, CONTEXT.md, .claude/**, .cursor/skills/**, scripts/**, .scratch/harness-v2/**, .scratch/triage/**
Stories: 11

## What to build

An agent knows which written things bind it now, which it may overturn and which only Nicklas may change. The three kinds are those in the spec under "Rules, choices and decisions". The existing ADRs become history, and each is sorted once.

## Acceptance criteria

- [ ] A new record, named by date and slug, states the split and what it supersedes. No earlier ADR is rewritten.
- [ ] `AGENTS.md` ranks the living rules, not the ADRs, as what holds now, and says when an ADR is read.
- [ ] The skills that write records and the domain doc describe the three kinds, and the three conditions for overturning a choice.
- [ ] `build` requires a pull request that overturns a choice to show the old choice, its premise, why the premise no longer holds and the changed rule.
- [ ] Every existing ADR appears once in a table in the pull request: rule moved (where), rule already stated (where), history only, or superseded (by what). A rule that came from a decision is marked as needing Nicklas.
- [ ] Rules the table finds contradicting each other are listed at the top of the pull request and are not settled by the ticket.
- [ ] A test fails when a new record takes a number instead of a date, or two records share a name.

## Seams

Script tests under `scripts/tests/`.

## Notes

Risk: medium. It changes what agents treat as binding.

Needs you: read the contradictions and the decision rows before merging.

Seen 2026-12-05: 81 ADRs, about 337 KB; 37 mention supersession and 9 say it in a status line or heading; 14 were added in the preceding seven days. Two numbers are used twice.

If the sorting is too large to review in one pull request, the ticket stops and proposes a split.
