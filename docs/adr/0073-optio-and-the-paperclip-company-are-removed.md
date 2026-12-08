# Optio and the Paperclip company are removed

Nicklas, 2026-11-30. Status: accepted. Terms: `CONTEXT.md`.

The bb harness and its Staff member Max were retired (containers stopped 2026-10-27), and there is to be no external software factory until a new one exists. The code that ran them was still in the repository, tested by CI and described by living docs as if it worked.

## Decision

1. **Optio is removed**: the bb plugin `@kit/bb-plugin-optio`, its CI step and check suite, its install page and its live checks (`scripts/live-check.mjs` and its registry, which named only Optio checks).
2. **The Paperclip company is removed**: its configuration as code, and the Paperclip rules in living docs. The per-issue database script `scripts/factory-db.sh` stays; whoever works in the worktree runs it.
3. **A milestone with no app surface records a demo only.** `/to-spec` no longer asks for live checks.
4. **Nothing replaces them.** A new factory is a new decision.

## Supersedes

Earlier ADRs are not rewritten. This note supersedes, as far as they depend on Optio:

- ADR-0062: the factory plugin dispatches and owns gate verdicts.
- ADR-0063: Max runs dispatch and triage.
- ADR-0065: operating settings live in Optio.
- ADR-0066: an answered `Approval` resumes in its Issue thread.
- ADR-0067: the Reviewer runs on another vendor's model through Optio's proxy.

The rules those ADRs share with other work stand: the gate scripts, write scope and auto-land's checks are unchanged.

## Not covered

The retired Charter and scripts under `staff/`, the bb workflows under `.bb/` and the pages and scripts that only serve them are still in the repository. Removing them is a separate decision.

## Note, 2026-12-08 (slack-bot/01)

Point 4, "A new factory is a new decision", is answered for starting work by ADR-0086: the Coordinator starts Ready tickets by fixed rules, from when that record takes effect. Nothing removed here comes back.
