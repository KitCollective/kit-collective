# 08 · The mobile design lock states current rules only

Status: draft
Milestone: 1. Foundation
Blocked by: 07
write-scope: docs/design-system.md, docs/design-system/**, docs/adr/**, scripts/**, apps/mobile/tests/**, apps/mobile/.maestro/**, .claude/**, .scratch/harness-v2/**, .scratch/triage/**
Stories: 6

## What to build

Each mobile and shared design file says what is true now. Revision layers, change logs and replaced text are folded away; git and ADRs keep the history. No design decision changes on the way: where two layers disagree and it is not clear which wins, the question goes to Nicklas. Every removed claim is accounted for.

## Acceptance criteria

- [ ] No mobile or shared design file has a revision or change section, or a rule that another passage overrides.
- [ ] Every removed claim is listed as already stated (where), enforced by a named check, or dropped. The dropped list stands at the top of the pull request.
- [ ] Unclear conflicts are asked, with both passages quoted, and the answer is recorded under Notes. None is settled by the agent.
- [ ] Locked Danish product copy is unchanged. Proof: a script comparing the quoted strings before and after, with every difference explained.
- [ ] Token tables read by tests keep their values. The mobile theme tests and design checks are run and their output is in the pull request, because CI runs no package tests for a change to documents only.
- [ ] A fresh agent compares the old text and the new files for three chosen screens and finds no current rule missing. Proof: its report.
- [ ] The baseline command shows the new load for a UI ticket.

## Seams

The design loader; theme tests; design checks.

## Notes

Risk: high. A wrong merge changes what gets built.

Needs you: likely questions about conflicts during the work; read the dropped list before merging.

Work one file at a time with a fresh context for each. If the mobile files do not fit one session, stop and propose a split by component group.
