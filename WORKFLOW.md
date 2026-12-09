---
# Names, keys, and lanes live in factory.config.json — read that first.
# This file is the generic control-plane prompt. Do not hardcode a product here.
---

# Agent workflow

Specs and tickets are files in this repository, and they are the control plane (ADR-0079). The tracker contract (layout, ticket format, statuses) is `docs/agents/issue-tracker.md`. Linear is not used.

The runtime is a thread the Tech Lead starts for a ticket Nicklas named (`/issue-session`). Nothing dispatches or claims by itself, and a merge starts only through the enqueue thread below.

Load `factory.config.json` (product, lanes, approver, tracker paths, helper dir). Working skills are `.agents/skills/`.

## Run, review and merge

The Tech Lead starts Engineer and Reviewer threads directly, with full access through T3. State lives in the tracker files (later GitHub Issues), never in a thread. No thread routes work for other threads (ADR-0085).

Reviews run headless through Pi on OpenRouter, started through T3: model `openrouter/z-ai/glm-5.3-flash`, fallback `openrouter/deepseek/deepseek-v4.1-flash-1017`, thinking high, read-only tools (`--tools "read,grep,find,ls" --no-mcp`). These two are the only allowed reviewer models: never Grok, GPT or any other model, and never in a managed cloud. If both are unavailable, the pull request is held as `needs-decision` for Nicklas; a thread never picks another model itself. A high-risk pull request (hooks, auth, data, privacy) also gets a second reviewer: the other of GLM and DeepSeek. It is never Opus and never the Engineer's model. Grok is parked until Nicklas says otherwise.

Agents auto-merge through GitHub's merge queue when all of these hold on the current head: a reviewer passed that head, the required checks are green, the pull request is mergeable and clean, no blocking review comment is open, and no attention trigger applies. A short dedicated enqueue thread does it, and its only job is to put that one pull request in the merge queue. No Engineer or Reviewer thread merges or pushes to the integration lane.

An attention trigger makes the pull request wait for Nicklas's exact "merge <n>", given to the same enqueue thread. Vague approvals such as "pft" or "ok" do not count. The triggers: hooks and guards; reviewer or merge gates; branch protection; CI workflows; deploy and infrastructure; auth, secrets and env; data, migrations, deletion, privacy and legal; money; user-facing copy and design; ADRs and agent files that change Nicklas's decisions or trust roots; a ticket in `needs-decision`; more than three review rounds; a `## Decided by Nicklas` item added or changed; #676 and anything Nicklas flags. When unsure, ask Nicklas; do not auto-merge.

GitHub also requires one approving review before a pull request enters the merge queue or merges into `development`: a second lock, not a replacement. The approval comes from an identity that is not the pull request's author, because GitHub does not count a self-approval; the reviewer threads (the Pi review, and the second reviewer on high-risk pull requests) approve under that identity. Open until harness-v2/44 (agent identity) and harness-v2/58 (persona comments under their own name) are done: agents and Nicklas open pull requests from the same GitHub account, so nobody can give that approval yet. Until then the GitHub setting stays off, and the reviewer pass, the required checks and the attention triggers hold the line (harness-v2/61).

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

## Decided by Nicklas

The CI reviewer remembers nothing between rounds, so it can reopen what Nicklas already decided. A pull request description or an ADR may hold a section with the exact heading `## Decided by Nicklas` (ADR-0088). One item per decision: the decision in one sentence, then its three required parts, a quote, a time and a link.

```text
## Decided by Nicklas

- Decision: The path list is the rule: a file on no list does not wait.
  Quote: "ja, behold listen og kør en femte runde"
  Time: 2026-12-09 02:14 UTC
  Link: https://github.com/<owner>/<repo>/pull/<n>#issuecomment-<id>
```

The section runs to the next `#` or `##` heading, so put it above one: any other line in it, a footer included, makes it unparsable.

**The rule:** a decided item does not block. The reviewer may disagree in a non-blocking note. It blocks only on a concrete security flaw in how the decision is implemented, such as a bypass, a missing check or a leak. Disagreeing with the decision itself never blocks. A Reviewer thread applies the same rule to the items the `non-claude-review` check lists as applied.

**What counts.** The review script checks every item before any model sees it, from the description and from each ADR the pull request touches (read at the reviewed head). Only Nicklas's own words count, shown by one of two links:

- A conversation comment on a pull request or issue of this repository: written by Nicklas's account, not through an app, never edited, and the whole comment is exactly the quote (one line, at least four words).
- `docs/adr/<file>.md`, when that ADR **on the base branch** records the same decision and quote in its own section, and that record links to such a comment.

Nothing else can be checked, a project chat or T3 thread message included. Such an item is not applied, and the verdict names it with the reason. To make it count, Nicklas writes the sentence as a comment themselves; an agent never writes it for them, and a relayed decision counts only through one of the two links. A section that cannot be parsed applies nothing, and the review runs as usual. A file in `docs/adr/` whose name holds anything but letters, digits, `-` and `_` is not read: nothing in it counts, and the pull request waits for `merge <n>`.

**It cannot be widened quietly.** A pull request that adds or changes a decided item is attention by itself: both reviewers run, and the merge queue refuses it until Nicklas comments exactly `merge <n>` on the pull request after the passing review. A section changed after a review, or a quoted comment edited or deleted, voids that review: push, so the head is reviewed again.

## Landing

The merge follows `## Run, review and merge`: automatic when no attention trigger applies, otherwise after Nicklas's "merge <n>". After the queue has merged it, a session confirms with `gh` that the merge commit is on `lanes.integration` and its checks are green, sets `Status: merged` (in the next commit that touches the ticket if the lane is protected) and reaps the worktree (`/reap-worktree`). A red lane is reported, not marked merged.

## When a human is needed

Set `Status: needs-decision`, write the question under `## Notes` with the date, and ask in the session. Do not guess a product decision.

## Promotion

A **milestone** is a handful of vertical slices and the unit that promotes to staging. When all its tickets are `merged` or `canceled`, the release helper prepares integration → staging, and later staging → production. A person merges both. Lanes come from `lanes` in factory config.

## Guardrails

- Never push directly to staging or production lanes.
- Never create, read or change anything in Linear.
- Never set a `triage` or `draft` ticket to `ready`.
- Never merge or enqueue outside the rule in `## Run, review and merge`; when an attention trigger applies, only Nicklas's "merge <n>" for that pull request starts the enqueue.
- The session that wrote the code does not give the review verdict.
- Secrets stay in env / GitHub Environments.
