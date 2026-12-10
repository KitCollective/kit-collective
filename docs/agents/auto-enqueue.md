# The Enqueue workflow

A GitHub Actions workflow puts a pull request in the merge queue when no attention trigger applies, so nobody has to start an enqueue thread for it (ADR-0092, harness-v2/72). Files: `.github/workflows/enqueue.yml`, `scripts/auto-enqueue.mjs`, the decision in `scripts/lib/enqueue-decision.mjs`.

## What it does

On `CI` and `Non-Claude review` finishing, and every 15 minutes, it looks at every open pull request into `development`. For each it reads, from GitHub and in its own process, the facts below. It never believes the pull request text, a comment or an agent's report about them.

| Fact | Refusal code |
| --- | --- |
| The switch `AUTO_ENQUEUE` is `true` | `switch-off` |
| Fewer than three failures in a row among what it enqueued before | `breaker` |
| Fewer merges today than `AUTO_ENQUEUE_DAILY_CEILING` (default 100) | `ceiling` |
| Open, not a draft, into `development`, not already queued | `not-open`, `draft`, `wrong-base`, `already-queued` |
| Merge state `CLEAN` | `not-clean` |
| Every required check of the `lane-development` ruleset is `success` on the head | `check-not-green`, `no-required-checks` |
| The latest `Non-Claude review` workflow run on the head succeeded, and the verdict that run's own log names is a success with a readable round (`judgeReview`, the function the merge queue asks too; the sweep reads the logs) | `no-review` |
| The review did not go past its round limit, and Nicklas's word did not lift it | `round-limit` |
| The review did not read the pull request as high risk | `high-risk-review` |
| No changed path (or rename source) on the high-risk list or under `.github/` | `high-risk-path` |
| No label `needs-nicklas` | `flagged` |
| No `## Decided by Nicklas` section in the description | `decided` |
| A `Risk:` line that says `low` or `normal` | `risk-line` |
| No review that still asks for changes | `blocking-review` |

The first refusal in that order is reported. When all hold, it puts exactly that head in the queue (the call refuses if the head moved), adds the label `auto-enqueued` and comments what it checked. The merge queue's own `non-claude-review` job then checks the review again for the whole group.

## The Risk line

A public workflow cannot read a private ticket. The Engineer copies the ticket's `Risk:` line into the pull request description, on its own line, for example `Risk: low`. Inside a fenced code block or an HTML comment it does not count. A missing line, or anything but `low` or `normal`, is attention. The line comes from the Engineer, so the path list and the review's own risk mark come first and cannot be talked down by it.

## Why the workflow run counts, not only the verdict

A check run can be written by any workflow with a token, so a check run named `non-claude-review` with a success on it is not proof by itself. The workflow run of `non-claude-review.yml` on `pull_request_target` runs from the base branch and a pull request cannot make it succeed, so the verdict counts only when it names such a run (harness-v2/74). `decide()` takes GitHub's own check runs and workflow runs and asks `judgeReview` in `scripts/lib/review-risk.mjs`; the review script and the queue's `non-claude-review` job ask the same function, so the three cannot disagree. A pull request that adds or changes a workflow is under `.github/` and is attention anyway. The rules are in `docs/agents/server-side-enforcement.md`, "Which check run is the verdict".

## Switches

- **On and off:** the repository variable `AUTO_ENQUEUE` (Settings, Secrets and variables, Actions, Variables). Only `true` switches it on. It is not in the workflow file, so a pull request cannot set it.
- **Ceiling:** `AUTO_ENQUEUE_DAILY_CEILING`, merges a day made by this workflow, default 100 (ADR-0087 point 7). A whole number from 0 up; 0 stops it, and an empty or odd value is the default.
- **Breaker:** it looks at the last ten pull requests labelled `auto-enqueued`, newest first (one request). A pull request that ended with a red merge commit, was closed, or was dropped from the queue is a failure; one still in the queue or whose merge commit has not reported is neither. Three failures in a row, with no success between, open the breaker. Remove the label `auto-enqueued` from the failed pull requests, or fix the cause and let one merge, to close it. A pull request that was enqueued but whose label or comment then failed to write has no label and is not counted by the ceiling or the breaker; the run says so.
- **Dry run:** run the workflow by hand with `dry-run` on (the default for a manual run), or `node scripts/auto-enqueue.mjs --dry-run` with a token that can read the repository. It prints the decision for every open pull request and writes nothing, also with the switch off.

## What it does not do

It never merges an attention pull request, never reviews, fixes or rebases anything, and never sets a ticket status. A pull request it refuses waits for what the refusal says: Nicklas's word, a fix, or the next green check.
