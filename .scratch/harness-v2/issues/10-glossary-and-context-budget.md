# 10 · A glossary that is only a glossary, and a budget CI holds

Status: draft
Milestone: 1. Foundation
Blocked by: 06, 09
write-scope: CONTEXT.md, GLOSSARY.md, AGENTS.md, WORKFLOW.md, README.md, DESIGN.md, staff/**, .bb/**, docs/**, scripts/**, .claude/**, factory.config.json, apps/**, packages/**, seed/**, .scratch/harness-v2/**, .scratch/triage/**
Stories: 6

## What to build

`CONTEXT.md` becomes `GLOSSARY.md` and holds domain terms and their meaning, nothing else. The orchestration section leaves it. Other content is moved to where it is enforced or read, or dropped in the open. Every living reference follows. Then CI holds the budget: it fails when a governing document grows past its ceiling.

## Acceptance criteria

- [ ] `GLOSSARY.md` exists, `CONTEXT.md` does not, and no living file names the old one. ADRs, `.scratch/` history and applied database migrations are not rewritten.
- [ ] Every entry is a term and its meaning. The orchestration section is gone, and the old documentation generator is not run.
- [ ] Every removed claim is listed as moved (where), enforced by a named check or dropped, with the dropped list at the top of the pull request.
- [ ] No domain term is lost. Proof: the list of terms before and after.
- [ ] Changes in app, package and seed files are comments and test titles only; no migration file changes. Proof: shown in the pull request.
- [ ] CI fails when a governing document passes its ceiling, and the message says which one and by how much. Proof: a script test.
- [ ] Ceilings are the sizes after this ticket plus at most a tenth.
- [ ] The measured load of a UI ticket is within the budget recorded in `.scratch/harness-v2/context-budget.md`. If it is not, the ticket stops with the gap and the options.

## Seams

Script tests under `scripts/tests/`; the baseline command from ticket 01.

## Notes

Risk: medium. Wide but mechanical outside the glossary itself. Run alone: its write-scope overlaps almost everything.

Needs you: read the dropped list before merging. A stop only if the budget cannot be met.

After this, a product ticket that grows a governing document past its ceiling must trim it or ask for a higher ceiling.
