# Server-side enforcement for autonomous agents

Goal: T3 agents run with full access on t3-kc and the PC, and the merge rules hold even if an agent ignores a hook. Hooks and `AGENTS.md` rules guide an agent; GitHub decides what can merge. This is an attention item (branch protection, gates, agent files, secrets): nothing here is live until Nicklas applies it.

## What GitHub enforces after this change

| Rule | Where | Agent can switch it off? |
| --- | --- | --- |
| No direct push, merge queue, required `test` | ruleset `lane-development` (already live) | No: no bypass actors, and the token has no admin right |
| `test` and `non-claude-review` must come from the GitHub Actions app (`integration_id` 15368) | ruleset | No: a commit status or check posted with a token does not count |
| `non-claude-review`: one model per round finds nothing proven on the current head (GLM 5.3 Flash; DeepSeek V4.1 Flash only when GLM gives no usable answer) | `.github/workflows/non-claude-review.yml`, `scripts/non-claude-review.mjs` | No: runs from the base branch with a repo secret, never from PR code |
| Queue re-checks the proof for every PR in the merge group: the head's verdict is a success written by a successful run of the review workflow on that head (see "Which check run is the verdict") | same workflow, `merge_group` job, runs the base-commit script | No |
| `## Decided by Nicklas` (ADR-0088): only a checked item reaches the reviewer as a decision (an unchecked link goes as "not verified"), and a PR that adds or changes one needs Nicklas's `merge <n>` comment | `scripts/non-claude-review.mjs`, `scripts/lib/review-risk.mjs` | Not from the app's account. See Known limits |
| Attention paths need Nicklas's approval | `.github/CODEOWNERS` + `require_code_owner_review` | No: a PR that edits CODEOWNERS or the workflow is itself owned by Nicklas |
| A new push dismisses approvals | `dismiss_stale_reviews_on_push` | No |

What this does not cover: attention categories that are not paths (user-facing copy, money, legal text, `needs-decision`, #676). Those stay a policy rule: wait for Nicklas's exact `merge <n>`.

## How the review check decides (ADR-0089)

The six rules, and how the script holds each:

| Rule | In `scripts/non-claude-review.mjs` and `scripts/lib/review-risk.mjs` |
| --- | --- |
| 1. One model per round | A high-risk path only makes the prompt strict. Never two verdicts in a round |
| 2. GLM gives the verdict | DeepSeek is called only after GLM gave no usable answer, under the same rules |
| 3. A blocking finding carries proof | The answer holds a JSON block beside the verdict line. A finding blocks only with a file in the diff, an added or removed line number, that line's text, and a reproduction (input, expected, actual). A proof that quotes `BEGIN FINDINGS`, `END FINDINGS` or a `VERDICT:` line is a comment too, so text in the diff cannot pass for the answer's own block. Anything else is listed as a comment with the reason. `VERDICT: CHANGES` without a standing finding is green; `VERDICT: APPROVE` with one is red |
| 4. No answer is not a finding | Empty, cut off, unparsable, timeout, network and non-2xx are retried: 3 calls per model, 6 in all |
| 5. Later rounds are narrow | "Changed" compares the pull request's own diff at the previous head with its diff now, so a merge of `development` adds nothing. If the previous head left the branch history, the whole diff is read and the round count stays |
| 6. At most three rounds | After a third round with an open finding, no model is called and the check stays not green |

| Check conclusion | Means |
| --- | --- |
| `success` | No proven finding. Comments may be listed |
| `failure` | A proven finding is open (or the diff is too large to review) |
| `action_required` | Nothing was judged: no usable answer from either model, the script failed, or the round limit is reached. Never `neutral` or `skipped`, which a required check accepts |

The round number, the previous head and the open findings are read from the first line of earlier verdicts (the check runs of "Which check run is the verdict"), on every head the workflow has run on. A description or a comment is never read for them. Nothing the model writes is run, and the pull request's code is never checked out.

No open finding is ever dropped from that state. When the state grows past 50,000 characters, every finding is shortened step by step (300, 120, 40 characters per field), and last to its place only (file, side, line). To make that always fit, an answer holds at most 250 findings: one with more counts as unparsable, so it never turns green and, after six such answers, ends as `action_required`.

A push or a reopen after `action_required` for lack of an answer tries again; such a run is no round. A run on a head that already has a verdict, or a push that leaves a green pull request's own diff as it was, repeats the verdict and calls no model.

The round state also holds a digest of the `## Decided by Nicklas` sections and items the verdict rested on (ADR-0088). A verdict is repeated only when the digest is unchanged, and the queue reads the sections again and refuses a success whose digest differs, so a section edited after the review needs a push or a reopen. A pull request that adds or changes an item also needs Nicklas's `merge <n>` comment after the verdict.

The job allows 75 minutes: 2 models x 3 calls x 10 minutes, plus 4 pauses of 10 seconds, is 60.7 minutes at worst.

## Apply (Nicklas, in this order)

1. Add the Actions secret `OPENROUTER_API_KEY` (repo Settings, Secrets and variables, Actions). Use a key with a spend cap. The workflow asks OpenRouter not to use providers that log or train on prompts.
2. Merge the PR that adds this file. Let `non-claude-review` run once on a PR so the check exists.
3. Apply the ruleset: `gh api -X PUT repos/KitCollective/kit-collective/rulesets/21607982 --input .github/rulesets/lane-development.json`. If the check is required before the workflow exists, every PR blocks, so do step 2 first.
4. Replace the T3 machines' GitHub login with the app token below, then check that `gh api repos/KitCollective/kit-collective/rulesets` answers 403 from a machine.

`lane-staging` and `lane-production` stay as they are: promotion PRs are too large for an automated review, and production already needs an approval.

## GitHub App for the T3 machines

Agents act through a GitHub App `t3-kc` in the KitCollective organization, not through Nicklas's login. Everything they do shows as the app's bot account, tokens last one hour, and Nicklas can approve the bot's PRs. A token owned by Nicklas would make him the author of every agent PR, and GitHub does not let an author approve their own PR.

App setup (Nicklas): webhook off; repository permissions Contents RW, Pull requests RW, Issues RW, Actions R, Metadata R; installed on `KitCollective/kit-collective` only. Never grant Administration, Workflows, Secrets, Variables, Environments, Commit statuses write or Checks write. Without Workflows the app cannot push a change to `.github/workflows`. Generate a private key, and put the file on t3-kc and the PC yourself (mode 600). Never in chat or git.

| Env variable | Holds |
| --- | --- |
| `KC_APP_ID`, `KC_APP_INSTALLATION_ID` | the app and installation ids (not secret) |
| `KC_APP_PRIVATE_KEY_FILE` | path to the private key file on the machine |
| `GH_TOKEN` | set per session: `export GH_TOKEN="$(node scripts/github-app-token.mjs)"` |
| `OPENROUTER_API_KEY` (Pi, per machine) | in Pi's `auth.json`; t3-kc still lacks it |
| `OPENROUTER_API_KEY` (GitHub Actions secret) | the key for the CI review |

The key file is still a secret a full-access agent can read; the damage is limited to what the app may do. Remove Nicklas's own `gh auth` login (admin) from t3-kc and the PC. The private repo gets no app installation on t3-kc or the PC (Mac only).

## T3 runtime

- t3-kc and the PC: launch threads with runtime mode `full-access`, always with the KitCollective `projectId` of that machine. The limit is the token, not a prompt.
- Mac: keeps approval mode, plus an allow list in the user-level Claude settings file (`settings.json` in the Claude config folder in the home directory) so routine commands stop prompting. Proposed, not applied:

```json
{
  "permissions": {
    "allow": [
      "Bash(node scripts/private-home.mjs:*)",
      "Bash(git fetch:*)",
      "Bash(git status:*)",
      "Bash(git log:*)",
      "Bash(git diff:*)",
      "Bash(gh pr view:*)",
      "Bash(gh pr list:*)",
      "Bash(gh pr checks:*)",
      "Bash(pi --print --no-session --no-mcp --no-approve:*)"
    ]
  }
}
```

## Which check run is the verdict (harness-v2/74)

The required check `non-claude-review` is bound to the GitHub Actions app (`integration_id` 15368), and every workflow with `checks: write` is that app. Any of them can write a check run with that name, that title and a success. GitHub also files such a run in the first check suite of the head, which is the review workflow's own, so neither the app nor the suite tells a verdict from a forgery (recorded in `scripts/tests/fixtures/review-gate/recorded/`, from the stack sandbox, 2026-12-10).

What a pull request cannot fake is the workflow run. One function, `judgeReview` in `scripts/lib/review-risk.mjs`, decides, and the review script, the merge queue's `merge_group` job and `scripts/lib/enqueue-decision.mjs` all call it. A check run is a verdict only when its `external_id` names a run that is:

- of `.github/workflows/non-claude-review.yml`,
- on the `pull_request_target` event, which runs the base branch's copy of the file,
- on this very head (the run's `head_sha` is the pull request's head), and
- for the head's verdict, the latest such run on the head.

The head passes only when that run ended in `success` and its verdict is a success. The script writes its own run id into the check run (`GITHUB_RUN_ID`); a forged check run can name a run, but cannot make the run succeed. A forged check run in the same suite, a later one, one with a round state, or one that names another workflow's run is not read: not by `verdicts()`, `queueBlock()` or the round memory, and not by the enqueue decision.

At the round limit the run that reached the limit ends without success, and Nicklas's word is written as a green check that names that run and says `lifted`. The queue does not believe that check: it looks for his `merge <n>` comment or his Approve review itself. The enqueue decision always sends a lifted head to him.

The jobs of the workflow name their permissions. Only the two that write a verdict (`review`, `merge-word`) have `checks: write`; the queue's job has `checks: read`. CI has `contents: read` and no write. `scripts/tests/workflow-permissions.test.mjs` is red when a workflow file names none, when CI or the queue's job can write, and when the review workflow can start on a `pull_request` event or check out the pull request's code.

A check run that an older script wrote names no run, so it no longer counts: a head that was reviewed before this change needs a push or a reopen to be reviewed again.

What this does not close. A pull request that edits the review workflow's own file changes the YAML that the merge group runs (the queue's job runs the base commit's script, but the file that starts it is the group's). That is what `.github/**` being attention is for, and the enqueue decision refuses anything under `.github/`. And GitHub's own required check is satisfied by a name, which is why the queue's job and the enqueue decision look behind it.

## Known limits

- The review model can be talked into approving by text in the diff. The prompt tells it to ignore instructions in the diff, and a high-risk diff is attention, but every diff rests on one cheap model plus `test`. Treat it as a proof that a non-Claude review happened, not as a guarantee.
- A model outage or a 402 (low OpenRouter balance) leaves the check at `action_required`. Push, reopen or re-run the workflow; do not bypass.
- The proof check shows that the cited line is real and that a reproduction is written down. It cannot run the reproduction, so it cannot tell a true one from a made-up one.
- A defect no added or removed line shows (a missing test, a binary file, a file mode) can only be a comment.
- The round state is read only from a check run that names a run of the review workflow on that head (see "Which check run is the verdict"). A workflow added to a pull request branch can still write a check run, but it is read neither as state nor as a verdict.
- The round count belongs to the pull request. A new pull request starts at round 1; opening one to escape the limit is against the rule, and nothing stops it.
- While `non-claude-review` is required with no bypass actor, GitHub will not queue a head whose check is not green. After the round limit, Nicklas's `merge <n>` is the decision; carrying it out needs a right only Nicklas has.
- A decided item and the `merge <n>` comment are proved by the GitHub account that wrote them, and agents on the T3 machines act under Nicklas's own login until harness-v2/44. So a comment from that account does not prove that Nicklas typed it, and an agent that holds the login can write the quote and the `merge <n>`; the script cannot tell. What is fail-closed already: the quote must be the whole comment (a footer or an attribution marker appended to it, as agents often do, makes it fail), and an item needs Nicklas's `merge <n>`. What is not: an agent can write the bare quote and the `merge <n>`. Only removing that login from agent machines closes the rest (the app setup below).
- The script checks that the quote is Nicklas's. It cannot check that the author's one-sentence summary says the same; the reviewer is told that a decision covers only the quoted words, and Nicklas sees the item before writing `merge <n>`.
- Editing a description starts no new review (the workflow does not run on `edited`, and the agent app cannot change a workflow file). A changed `## Decided by Nicklas` section, or a quoted comment edited or deleted, makes the queue refuse the old verdict until a push or a reopen has the head reviewed again, as a new round. The rest of the description is not part of that proof.
- Attention paths live in two places (`CODEOWNERS`, `scripts/lib/review-risk.mjs`). A test keeps the risk list honest; keep CODEOWNERS in step by hand.
