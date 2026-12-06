# Plan: Linear out, local tickets in

Base: `origin/development` at `56e2bf2b`. Branch: `claude/local-tracker`. Nothing outside this file is edited yet.

## Proposed local contract

- Spec: `.scratch/<effort>/spec.md`. Tickets: `.scratch/<effort>/issues/NN-slug.md`, with a `README.md` holding the milestones.
- Ticket fields: `Status`, `Milestone`, `Blocked by`, `write-scope`, `Stories`, What to build, Acceptance criteria, Seams, Notes. Reference: `<effort>/NN`.
- Status: `triage` → `draft` → `ready` → `in-progress` → `built` (PR open) → `merged`. Also `needs-decision` and `canceled`. `landed` and `done` in older files read as `merged`; old files are not rewritten.
- Dispatch: Nicklas starts a session for named tickets. A ticket may start when it is `ready` and every `Blocked by` is `merged`. Only Nicklas moves `draft` to `ready` (or approves it in the `/to-tickets` quiz).
- Merge: Nicklas approves the PR. No auto-land.
- Signal-up and proposals: a ticket file with `Status: triage` under `.scratch/triage/issues/`, same caps as today.
- Evidence and review findings: on the PR.

## New

- `docs/adr/0079-specs-and-tickets-are-local-files.md`: supersedes the Linear parts of ADR-0001, 0004, 0024, 0028, 0051, 0053, 0057, 0058, 0061, 0062, 0063, 0066 (list to be verified line by line while writing). Old ADRs are not edited.

## Rewritten

| Area | Files |
| --- | --- |
| Root | `AGENTS.md`, `WORKFLOW.md`, `CONTEXT.md` (factory terms), `README.md` (factory section), `factory.config.json` and `factory.config.example.json` (add a `tracker` block) |
| `docs/agents/` | `issue-tracker.md`, `triage-labels.md`, `signal-up.md`, `qualified-proposals.md`, `planning-stack.md`, `write-scope.md`, `error-ratcheting.md`, `domain.md`, `device-flows.md`, `template.md` |
| `.cursor/skills/` | `_shared/factory.md`, `to-spec`, `to-tickets`, `issue-session`, `implement`, `code-review`, `signal-up`, `land`, `grill-with-docs`, `ask-me`, `tdd`, `diagnosing-bugs`, `research`, `prototype`, `handoff`, `wizard`, `seed-run`, `create-new-skill`, `improve-codebase-architecture`, `reap-worktree`, `to-design`, `to-video-brief`, `area-nest` |
| `.cursor/agents/` | `lead.md`, `checker.md`, `release.md`, `backend.md`, `frontend.md`, `devops.md` |
| `.cursor/rules/` | `orchestration.mdc`, `project.mdc`, `scope-signal-up.mdc`, `write-scope.mdc`, `pre-review-gate.mdc`, `secrets.mdc`, `design-system.mdc` |
| Ratchet hook messages | `.cursor/hooks/block-dangerous-git.sh`, `block-manual-seed-development-proof.sh`, `protect-ratchet.sh`: message text only, no pattern changes |

## Marked archived (banner on top, body kept)

`docs/agents/automations.md`, `docs/agents/bb-harness.md`, `docs/agents/scenarios.md`, `.cursor/skills/bootstrap-linear/`, `.cursor/skills/bb-orchestrate/`, `.cursor/agents/planner.md`.

## Scripts: what does not work with a local ticket

These read Linear or require a `KIT-n` key. This is already true today for local tickets.

| Script | Replacement in the docs |
| --- | --- |
| `gate.mjs pre-review` / `review` / `land` | `pnpm check:review-gate`, `check-pr-write-scope.mjs`, `wait-for-checks.mjs`; merged and green checked with `gh` |
| `session-check.mjs`, `resume-point.mjs`, `head-changed.mjs`, `review-mode.mjs`, `workpad-has-plan.mjs`, `start-decision.mjs --issue` | Read the ticket file and the PR |
| `review-matrix.mjs` via `linear.mjs`, `audit-receipt.mjs` | Review verdict as a PR comment |
| `auto-land.mjs`, `land-approved.mjs` | Nicklas merges |
| `scenarios.mjs`, `reap-environments.mjs`, `.bb/workflows/*` | Retired with bb |
| `request-device-flows.mjs` and the `run-device-flows` label | Gap: the hosted run finds the slice flow by a `kit-<n>` branch name. Local tickets use `apps/mobile/.maestro/device-run.sh` on the Mac |
| `linear.mjs`, `bootstrap-linear.mjs`, `scripts/e2e/linear.mjs` | Archived |
| `generate-harness-docs.mjs` | Would write Linear text back into `AGENTS.md` and `CONTEXT.md`. Docs say never to run it; making it refuse is part of the script decision |

`check-pr-write-scope.mjs`, `wait-for-checks.mjs`, `merge-lock.mjs`, `check:review-gate`, `verify` work without Linear.

## Tests and CI

- `scripts/tests/check-signal-up-create-contract.mjs` (its own CI step) **fails** after the rewrite: it requires the phrases "Linear CLI" and "PI worker" in `README.md` and "Never claim from Linear **Triage**" in `WORKFLOW.md`. It is a ratchet, so it needs Nicklas's yes. Proposal: rewrite it to guard the same rule locally (leftovers are filed as `triage`, never `ready`).
- `status-names.test.mjs`, `gates.test.mjs`, `auto-land.test.mjs` and others read `states` / `labels` / `linear` in `factory.config.json`. Those keys stay, documented as read only by archived scripts.

## Not touched

Linear itself; old ADRs; existing `.scratch` efforts; `.claude/` (including its `linear.mjs` allow rules); `staff/` (already retired); `apps/`; vendored Expo skills ("linear" there means gradients); `.env.example`, `bb.env`, `.bb-env-setup.sh`.
