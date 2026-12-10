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
| A successful verdict from the review script on the head, with a readable round | `no-review` |
| The review did not go past its round limit, and Nicklas's word did not lift it | `round-limit` |
| The review did not read the pull request as high risk | `high-risk-review` |
| No changed path (or rename source) on the high-risk list or under `.github/` | `high-risk-path` |
| No label `needs-nicklas` | `flagged` |
| No `## Decided by Nicklas` section in the description | `decided` |
| A `Risk:` line that says `low` or `normal` | `risk-line` |
| No review that still asks for changes | `blocking-review` |

The first refusal in that order is reported. When all hold, it puts exactly that head in the queue (the call refuses if the head moved), adds the label `auto-enqueued` and comments what it checked. The merge queue's own `non-claude-review` job then checks the review again for the whole group.

## The Risk line

A public workflow cannot read a private ticket. The Engineer copies the ticket's `Risk:` line into the pull request description, on its own line, for example `Risk: low`. Inside a code block or an HTML comment it does not count. A missing line, or anything but `low` or `normal`, is attention. The line comes from the Engineer, so the path list and the review's own risk mark come first and cannot be talked down by it.

## Switches

- **On and off:** the repository variable `AUTO_ENQUEUE` (Settings, Secrets and variables, Actions, Variables). Only `true` switches it on. It is not in the workflow file, so a pull request cannot set it.
- **Ceiling:** `AUTO_ENQUEUE_DAILY_CEILING`, merges a day made by this workflow, default 100 (ADR-0087 point 7).
- **Breaker:** it looks at the last ten pull requests labelled `auto-enqueued`, newest first. A pull request that ended with a red merge commit, was closed, or was dropped from the queue is a failure; one still in the queue or whose merge commit has not reported is neither. Three failures in a row, with no success between, open the breaker. Remove the label `auto-enqueued` from the failed pull requests, or fix the cause and let one merge, to close it.
- **Dry run:** run the workflow by hand with `dry-run` on (the default for a manual run), or `node scripts/auto-enqueue.mjs --dry-run` with a token that can read the repository. It prints the decision for every open pull request and writes nothing, also with the switch off.

## What it does not do

It never merges an attention pull request, never reviews, fixes or rebases anything, and never sets a ticket status. A pull request it refuses waits for what the refusal says: Nicklas's word, a fix, or the next green check.
