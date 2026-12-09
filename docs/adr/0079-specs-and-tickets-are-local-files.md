# Specs and tickets are local files

Nicklas, 2026-12-04. Status: superseded by ADR-0091, and in part by ADR-0084 and ADR-0086.

Linear is no longer used. Efforts since 2026-12-01 already kept their tickets as files, but the agent instructions still sent every new agent to Linear.

## Decision

1. **The tracker is the repository.** A spec is `.scratch/<effort>/spec.md`. Tickets are `.scratch/<effort>/issues/NN-slug.md`, and `issues/README.md` holds the milestones. A ticket is referred to as `<effort>/NN`. The contract is `docs/agents/issue-tracker.md`.
2. **Status is a line in the ticket:** `triage`, `draft`, `ready`, `in-progress`, `built`, `merged`, plus `needs-decision` and `canceled`. Only Nicklas moves `draft` to `ready`, directly or by approving the `/to-tickets` quiz.
3. **Nothing dispatches by itself.** Nicklas starts a session for named tickets. A ticket may start when it is `ready` and every ticket it is blocked by is `merged`.
4. **Nicklas merges.** There is no auto-land and no agent merges on a status change.
5. **Leftovers are tickets with status `triage`** under `.scratch/triage/issues/`, never `ready`, with the same caps as before (3 signal-ups and 1 proposal per run).
6. **Evidence and review findings live on the pull request.**

## What this supersedes

The parts that depend on Linear in ADR-0001, 0004, 0024, 0028, 0051, 0053, 0057, 0058, 0061, 0062, 0063 and 0066: states, labels, comments, the workpad, dispatch, auto-land and resume by Linear status. Their other decisions stand. Those files are not rewritten.

## Consequences

- The combined gates (`scripts/gate.mjs`) and the other scripts that read Linear or require a `KIT-n` key do not work with a local ticket. They are kept, unused. The checks that still run are `pnpm check:review-gate`, `scripts/check-pr-write-scope.mjs`, `scripts/wait-for-checks.mjs` and `verify`; merged and green are checked with `gh`. This is fewer automatic checks before a merge.
- The hosted Device flow run finds a slice flow by a `kit-<n>` branch name. Until that changes, a local ticket's slice flow runs on the Mac with `apps/mobile/.maestro/device-run.sh`.
- `scripts/generate-harness-docs.mjs` would write Linear text back into `AGENTS.md` and `CONTEXT.md`. It is not run; both files are maintained by hand.
- The `states`, `labels` and `linear` keys in `factory.config.json` stay because archived scripts and their tests read them. The `tracker` key is what applies.

## Considered options

- *Another hosted tracker*: a second copy of what the spec files already say, and another key to hold.
- *GitHub Issues*: GitHub holds pull requests and CI; tickets beside the code are read without a network and reviewed in the same diff.

## Note, 2026-12-08 (slack-bot/01)

ADR-0086 supersedes, from when it takes effect, "Nothing dispatches by itself" in point 3: the Coordinator starts Ready tickets by fixed rules, and Nicklas can also start a session for named tickets.
