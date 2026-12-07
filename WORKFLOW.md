---
# Names, keys, and lanes live in factory.config.json — read that first.
# This file is the generic control-plane prompt. Do not hardcode a product here.
---

# Agent workflow

Specs and tickets are files in this repository, and they are the control plane (ADR-0079). The tracker contract (layout, ticket format, statuses) is `docs/agents/issue-tracker.md`. Linear is not used.

The runtime is a thread the Tech Lead starts for a ticket Nicklas named (`/issue-session`). Nothing dispatches, claims or merges by itself.

Load `factory.config.json` (product, lanes, approver, tracker paths, helper dir). Working skills are `.agents/skills/`.

## Run, review and merge

The Tech Lead starts Engineer and Reviewer threads directly, with full access through T3. State lives in the tracker files (later GitHub Issues), never in a thread. No thread routes work for other threads (ADR-0085).

Reviews run as Grok Build threads on t3-kc, started through T3: provider `cursor`, model `grok-4.7`, `reasoning_effort` high. Never in Grok Build's managed cloud. A high-risk pull request (hooks, auth, data, privacy) also gets a Claude Opus reviewer.

A pull request is merged only after Nicklas writes "merge <n>", through a short dedicated thread whose only job is to put that one pull request in GitHub's merge queue. #676 and any pull request he flags stay his own decision. Vague approvals such as "pft" or "ok" do not count.

## May this ticket start?

1. Nicklas named it for the thread the Tech Lead started.
2. Its `Status` is `ready`.
3. Every ticket in `Blocked by` is `merged`.
4. No ticket that is `in-progress` or `built` has an overlapping `write-scope`.

If a check fails, change nothing and say which one. Never start a ticket with `Status: triage` or `draft`, and never set either to `ready` yourself.

## Building a ticket

1. Read the ticket file, the effort's `spec.md` and milestone README. If a pull request exists, read its description, comments and review threads: they are the change request.
2. One ticket, one branch from the latest `origin/<lanes.integration>`, one pull request into it. Resume on the same branch.
3. Set `Status: in-progress` on the branch. Plans and notes go under the ticket's `## Notes`.
4. Follow `/build`: `/tdd` at the spec's seams; spawn every matching helper in `paths.helpers`. Mobile/EAS slices also load `.agents/skills/expo/` (`expo-overview` first, then the matching leaf). Stay inside `write-scope`.
5. Out of scope → `/signal-up` (`docs/agents/signal-up.md`), a file with `Status: triage`. Never widen the pull request, except for ratchet paths review required (`docs/agents/write-scope.md`).
6. Open the pull request. Title `<effort>/NN: …`; the description holds the `write-scope:` line, each Acceptance criterion with its proof, the helpers used and the evidence. A mobile slice follows `docs/agents/device-flows.md`.
7. **Before `built`:** rebase onto the integration lane until mergeable; run the full test graph and the typecheck of packages you edited; `pnpm check:review-gate` clean; all required GitHub checks green (`node scripts/wait-for-checks.mjs <pr>`; never ask the human whether CI is green); a new required env wired into every workflow that boots that process; the diff re-read against the design lock and architecture lock. Then set `Status: built`. Do not merge.

## Review

Judge only, in a context that did not write the code: a new Reviewer thread per round, as `## Run, review and merge` says. The first pass is complete: every hard finding, not the first three.

1. `/review`: every acceptance criterion and What to build clause against its evidence, each new test broken to see it go red, findings sorted by `.agents/skills/review/BAR.md`. The spec source is the whole ticket (What to build and Acceptance criteria) plus the effort's spec.
2. All required checks on the pull request are green and it is mergeable. Pending checks → wait.
3. Write one pull request comment: pass with a verdict per Acceptance criterion, or fail with every finding (file, what is wrong, what done looks like). A pass ticks the criteria `[x]` in the ticket file. A fail goes back to the same branch and pull request.
4. Max three review rounds; then set `needs-decision` and say why under Notes.

## Landing

Nicklas reads the pull request and writes "merge <n>" (`## Run, review and merge`). After the queue has merged it, a session confirms with `gh` that the merge commit is on `lanes.integration` and its checks are green, sets `Status: merged` (in the next commit that touches the ticket if the lane is protected) and reaps the worktree (`/reap-worktree`). A red lane is reported, not marked merged.

## When a human is needed

Set `Status: needs-decision`, write the question under `## Notes` with the date, and ask in the session. Do not guess a product decision.

## Promotion

A **milestone** is a handful of vertical slices and the unit that promotes to staging. When all its tickets are `merged` or `canceled`, the release helper prepares integration → staging, and later staging → production. A person merges both. Lanes come from `lanes` in factory config.

## Guardrails

- Never push directly to staging or production lanes.
- Never create, read or change anything in Linear.
- Never set a `triage` or `draft` ticket to `ready`.
- Never merge, enqueue or enable auto-merge without Nicklas's "merge <n>" for that pull request.
- The session that wrote the code does not give the review verdict.
- Secrets stay in env / GitHub Environments.
