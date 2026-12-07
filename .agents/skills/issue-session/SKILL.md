---
name: issue-session
description: Desktop pipeline for one named ticket or a batch — build, then a fix loop on the verdict of a Reviewer thread the Tech Lead starts, then report the pull request to the Tech Lead. Sequential or parallel.
disable-model-invocation: true
---

# Issue session start

Load `factory.config.json` then `WORKFLOW.md`. Resolve names from [../_shared/factory.md](../_shared/factory.md). The tracker contract is `docs/agents/issue-tracker.md`.

Run the **pipeline** on the tickets the human named: build until `build` ends in pass, then the **fresh review**, which the Tech Lead starts as a Reviewer thread of its own (this session does not spawn it), **fix the class** when the verdict returns work, and when the verdict is pass tell the Tech Lead. The merge into `lanes.integration` follows `WORKFLOW.md` `## Run, review and merge`: through the queue when no attention trigger applies, otherwise on Nicklas's exact "merge <n>". A **batch** is several tickets in one invocation — sequential or parallel.

This skill is Desktop / Cloud Agent. Nothing dispatches by itself: the Tech Lead starts the thread this skill runs in, and only for the tickets named (`WORKFLOW.md`, `## Run, review and merge`).

## Factory twist

- Follow [build/SKILL.md](../build/SKILL.md) by reading it. Do not slash-invoke `/build` (user-invoked skills cannot fire each other).
- Never run `/review` in this session or in a sub-agent of it: it runs only in a fresh Reviewer thread the Tech Lead starts (empty conversation, judge only). This session never posts the verdict and never treats its own reading of the diff as the pass verdict.
- Invoking this skill is **not** merge permission. A merge follows `WORKFLOW.md` `## Run, review and merge` and is done by an enqueue thread; this session never merges, never enqueues and never enables auto-merge itself. Follow [land/SKILL.md](../land/SKILL.md) only to verify a merge that happened.
- Statuses are the ones in `docs/agents/issue-tracker.md`. Do not invent others. Only Nicklas moves `draft` to `ready`.
- `/tdd`, `/signal-up`, `/diagnosing-bugs`, `/codebase-design` may run from inside the build follow-through (model-invoked).

## Issue thread

In T3 Code this skill runs in the ticket's **Engineer thread**, one ticket per thread: titled `Issue #<NNN> · <Project>`, started by the Tech Lead with full access. There is no orchestrator thread above it (ADR-0085). [docs/agents/issue-root-threads.md](../../../docs/agents/issue-root-threads.md) holds the model. In short:

- Step 2's claim on a `ready` ticket is the Engineer's (`/engineer` step 5), so its start check still sees `ready`. Step 4 runs in this thread. Step 5 is a Reviewer the Tech Lead starts as a new thread per round, with a fresh context, its own checkout, and the provider and model `WORKFLOW.md` names; this thread does not start it.
- This thread links the issue and the pull request and watches the pull request.
- State is in the ticket and the pull request, never only in this thread. When the pull request is open this thread tells the Tech Lead one line: `built`, or `blocked` with the reason (the Reviewer sends `review pass` or `review fail`).

## Inputs

From the human message, collect:

1. **Tickets** — `<effort>/NN` references or ticket paths (one or a **batch**). If none, ask once.
2. **Batch mode** — `parallel` only when the human said parallel / samtidigt. Otherwise **sequential**.
3. **Order** — the order the human listed them, with blockers first.

## Guardrails (every ticket)

Stop on that ticket (change nothing) when any of these hold. Continue the rest of the **batch**.

- `Status` is `triage`, `draft`, `canceled` or `merged` (`landed` and `done` read as `merged`)
- `needs-decision` without an answer under `## Notes` or in the chat
- A ticket in `Blocked by` is not `merged` (check with `gh` when the file lags)
- Another ticket that is `in-progress` or `built` has an overlapping `write-scope:`
- Another session is already building it: an open PR or remote branch you were not asked to resume, or recent commits on it. `git fetch origin` and `gh pr list` show this across machines; local worktrees do not

Write-scope overlap and fan-out: [references/batch.md](references/batch.md).

## Pipeline (one ticket)

Completion: the ticket is `built`, the review verdict on the PR head is green and the PR link is reported to the Tech Lead, **or** the ticket is stopped under Guardrails / loop cap with the reason under `## Notes`. After the pull request is merged (through the queue when no attention trigger applies, otherwise on Nicklas's exact "merge <n>"), step 7 closes it.

### 1. Load

The ticket file including `## Notes`, the effort's `spec.md` and milestone README. Attached PR → also its description, comments and review comments.

### 2. Claim

`ready` and unblocked: this session sets `Status: in-progress` on the ticket branch. `in-progress`, `built` or an answered `needs-decision`: resume on the same branch and PR, from what `## Notes` and the PR say.

A question or decision only a person can settle: `Status: needs-decision`, what is asked, the stage you stopped at and the date under `## Notes`, and ask in the session. On resume record `Resumed: <date>` there.

### 3. Lead (start)

Decide with rules, not a service:

```bash
node -e 'process.stdout.write(JSON.stringify({body:require("fs").readFileSync(0,"utf8"),labels:[]}))' < <ticket file> | node scripts/start-decision.mjs
```

It prints one JSON line with `plan`, `roles`, `engineerModel` (add `--red-audits <n>` and `--replan` when they apply). Spawn the **lead** (`.agents/specialists/lead.md`, strong model) in a fresh Task sub-agent with the ticket reference, mode `start` and that line. It writes `### Plan` under `## Notes` and returns `LEAD-RESULT <effort>/NN plan|plan-approval|stop <sentence>`. `plan-approval` and `stop` end this ticket's run until a person answers; `plan` goes on. A resumed ticket that already has `### Plan` skips the lead. The lead is spawned at start and at replan, never by the implementer.

### 4. Build

Follow [build/SKILL.md](../build/SKILL.md), which **reads** `### Plan` instead of planning, through its last step. Set `built` only when its Done when is pass. Do not merge.

### 5. Fresh review

**Before any reviewer exists**, from the PR's worktree: `pnpm check:review-gate`, `node scripts/check-pr-write-scope.mjs`, then `node scripts/wait-for-checks.mjs <pr> --timeout <s>` (ADR-0050). The wait is the one sanctioned wait; the ratchet hook denies the watch flag, sleeps and loops. Exit `0` go on, `1` red (fail, below), `2` still pending at the timeout, `3` behind or conflicting (merge the lane in, rerun), `4` retry once, then ask, `5` gh unusable (report the cause, do not retry). A review never sees what a script can say: red → fix it and stay in step 4. **Never ask the human whether CI is green.**

The combined gates (`node scripts/gate.mjs pre-review <pr> --issue <KIT-n>` and, after the reviewer, `node scripts/gate.mjs review <pr> --issue <KIT-n>`) read Linear and are **not run** for a local ticket (ADR-0079). The commands above and the matrix validation below stand in for them.

The Reviewer is a thread the Tech Lead starts for each round (`WORKFLOW.md`, `## Run, review and merge`). This session does not spawn it and does not post the verdict. The Tech Lead's brief tells it to read `.agents/skills/review/SKILL.md` and run it on this ticket's PR / merge-base diff, with the previous verdict comment and `lastReviewSha` when there is one, to return every hard finding (not the first three), and, when the change is high risk (ADR-0084 point 4), to keep the budget in `.agents/skills/review/BUDGET.md`: about 45 minutes from its first message, sweeps one at a time, and `incomplete` for a criterion left unverified, after which the next reviewer gets the same head and only the criteria that verdict lists. The Reviewer validates its matrix with `node scripts/review-matrix.mjs validate <file>` and posts the verdict comment unchanged. This session takes no verdict from an incomplete matrix or from a Reviewer that posted none.

This session reads the verdict the Reviewer posted:

- Hard findings, red required checks, or `CONFLICTING` → **fail**.
- All axes clean, `MERGEABLE`, required checks green → **pass**.

### 6. Fix loop (fail)

**Light fail first.** When every finding is tagged `[text]` or `[name]` and the checks are green: fix in place, run `node scripts/classify-fix-diff.mjs <lastReviewSha>`. `light` → read that diff against each finding (a Task that sees only the fix diff and the findings, not a three-axis review), rerun `pnpm check:review-gate`, post the updated matrix rows, then step 7. A light fail is not a review round; the third on one ticket counts as one. `full` → the tag was wrong: continue below as a normal fail.

Otherwise the ticket goes back to `in-progress`. The full finding set is in the verdict comment (file/criterion and what done looks like).

**Replan.** When the feedback shows the plan itself was wrong (wrong file split, a missing Role, a path outside the write-scope) or the implementer recorded a plan conflict under `## Notes`, spawn the lead again with mode `replan` and the `### Review feedback`, and run the implementer on the strong model. Otherwise the lead is not spawned again.

Then resume `build`: **fix the class**, not the cited file. Run its steps again from Fix round. Return to step 5.

Max three review rounds: a third fail sets `needs-decision` with the reason under `## Notes`. Max five CI-fail cycles, with the same outcome.

### 7. Pass, merge and close

Tick the Acceptance criteria `[x]` in the ticket file and push that as a ticket-file-only commit: `git diff <reviewed-sha>..HEAD --name-only` must show nothing else, and the required checks must be green again. Then report the PR link to the Tech Lead and stop for this ticket. The merge is automatic when no attention trigger applies, otherwise it waits for his "merge <n>" (`WORKFLOW.md`).

When the pull request is merged: follow [land/SKILL.md](../land/SKILL.md) (verify with `gh`, set `merged`), then [reap-worktree/SKILL.md](../reap-worktree/SKILL.md). Never rebase after the PR is open, and never rewrite a pushed branch.

## A step that returns no result

When a spawned step ends without its result line or verdict, check the real state yourself (the branch, the PR, the commands in step 5). Never take a silent step for a pass.

## After the batch

List each ticket: PR link and status, merged SHA once the pull request has merged, still in loop, waiting for a decision, or skipped (reason). Do not start unnamed tickets.
