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
| Attention paths need Nicklas's `merge <n>` | `scripts/lib/enqueue-decision.mjs` refuses them, and `.github/CODEOWNERS` lists them. The ruleset's `require_code_owner_review` is `false` on purpose (Nicklas, 2026-12-10: agents and he share one GitHub account, so no one could give that approval) | Not without his `merge <n>`: the script, the workflow and CODEOWNERS are attention paths themselves. See Known limits |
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
4. Replace the T3 machines' GitHub login with the `t3-kc[bot]` token below, then check that `gh api repos/KitCollective/kit-collective/rulesets` answers 403 from a machine.

`lane-staging` and `lane-production` stay as they are: promotion PRs are too large for an automated review, and production already needs an approval.

## GitHub App for the T3 machines

The agent identity is the GitHub App `t3-kc` (its bot account is `t3-kc[bot]`), owned by the KitCollective organization and installed on the public product repository and on the private repository. Not to be confused with the machine `t3-kc` named above. Agents fetch short-lived installation tokens (one hour) and act with those, so everything they do shows as `t3-kc[bot]`. No other agent account or app is created, and an agent session never uses Nicklas's personal `gh` login. A token owned by Nicklas would make him the author of every agent PR, and GitHub does not let an author approve their own PR. The ticket is harness-v2/44; this section is the product-side record of it.

### Permissions

Settings are Nicklas's. An installation holds one set of permissions for all its repositories, so a permission cannot differ per repository. The app asks for the fewest rights that work: Contents, Pull requests and Issues read and write, Checks read, Actions read, Metadata read (always on). Never grant Administration, Secrets, Variables, Environments, Commit statuses write or Checks write. What the app holds at any time, and the open choices about it, are kept in the private ticket harness-v2/44, not here.

### Which repository a token covers

The script requests a token for the public repository only, unless `T3KC_REPOSITORIES` names more; the Mac hub names the private repository as well. What decides which repositories a token can cover is the app installation's repository list in GitHub, which is Nicklas's setting and is not changed by this document.

### Key and environment

Nicklas generates the private key under the app's settings and puts the file on each machine himself (mode 600), outside every checkout and every worktree. Never in chat, git, a log, a pull request or a worktree.

| Env variable | Holds |
| --- | --- |
| `T3KC_APP_ID`, `T3KC_INSTALLATION_ID` | the app id and the installation id the token is for (not secret) |
| `T3KC_PRIVATE_KEY_PATH` | path to the private key file on the machine |
| `T3KC_REPOSITORIES` | optional, comma-separated repository names the token covers; unset means the public repository only. Only the Mac hub names the private repository too |
| `GH_TOKEN` | set per session: `export GH_TOKEN="$(node scripts/github-app-token.mjs)"` |
| `OPENROUTER_API_KEY` (Pi, per machine) | in Pi's `auth.json`; t3-kc still lacks it |
| `OPENROUTER_API_KEY` (GitHub Actions secret) | the key for the CI review |

`scripts/github-app-token.mjs` reads these names and no others; the older `KC_APP_*` names are gone, so a machine that still sets them gets the "set T3KC_..." message and exit 2. It sends the `repositories` field with every token request: the public repository when `T3KC_REPOSITORIES` is unset, else the names listed (bare names only; an owner, a wildcard or an empty entry exits 2 before any request).

The key file is still a secret a full-access agent can read; the damage is limited to what the app may do and to the repositories the installation covers. Remove Nicklas's own `gh auth` login (admin) from t3-kc and the PC.

### Which identity a session uses (harness-v2/44)

A session acts as `t3-kc[bot]` only for what it sends with the app's token. Two paths exist and they do not follow the same variable:

- `gh` (and the scripts that call it, such as `scripts/tracker.mjs`) reads `GH_TOKEN` before any stored login. After `export GH_TOKEN="$(node scripts/github-app-token.mjs)"` it is the bot.
- `git push` over HTTPS does not read `GH_TOKEN`: it uses the credential helper of the machine (on the Mac `osxkeychain`, which holds Nicklas's own login). A plain `git push` is therefore Nicklas's, whatever `GH_TOKEN` says. To push as the bot, override the helper for that one command:

```
git -c credential.helper= -c credential.helper='!f() { echo username=x-access-token; echo "password=$GH_TOKEN"; }; f' push origin <branch>
```

Set the commit author too (`user.name` `t3-kc[bot]`, `user.email` `<bot user id>+t3-kc[bot]@users.noreply.github.com`), or the commits show someone else even when the push and the pull request are the bot's.

The command that shows which identity a `gh` call uses is `gh auth status`. With the app token it prints `Logged in to github.com account t3-kc[bot] (GH_TOKEN)`; without it, the stored login of the machine (`(keyring)`). The identity of a comment or a pull request is the author GitHub shows on it.

| Harness | Mac | Windows (PC and t3-kc) |
| --- | --- | --- |
| Claude Code, `gh` and scripts in the shell | Covered: `export GH_TOKEN=...` in the session; `gh auth status` and the comment author show `t3-kc[bot]`. | Not covered: the key is not on the machine yet. |
| Claude Code, `git push` | Covered only with the credential override above; a plain push is Nicklas's login. | Not covered, as above. |
| Codex | Not covered: not run against the app token. | Not covered. |
| T3 Code tools (`pull_request_create`, `pull_request_merge`, `ci_rerun`, `ci_logs`) | Not covered: not shown to follow `GH_TOKEN`; they may act with the machine's own login. | Not covered. |

A row changes from "not covered" only with the command and its output as proof, run on that machine.

### Switching the identity off

One action, by Nicklas: suspend the app's installation on the organization (organization settings, GitHub Apps, the app's installation, Suspend). GitHub then blocks the installation's access, so requests made with its tokens are refused; nothing is deleted. The switch is meant to be tried once and restored (the proof of harness-v2/44); until that is done, treat the effect as expected, not shown. Restore it with Unsuspend on the same page. While it is suspended an agent session has no GitHub identity and falls back to whatever login the machine holds, so remove the stored login on the T3 machines first (see "Key and environment"). Removing the private key under the app's settings also stops new tokens, but not the ones issued in the last hour.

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

A check run that names a run is no better: a run's id is public, and the same token can write a later check run that cites it and says anything, in its text (the round state, the decided digest, the `High risk.` flag) as well as in its conclusion. What a pull request cannot write is another run's own log. The review script prints the id of the one check run it wrote (`verdict-check-run: <id>`) into the log of its `review` job, and `judgeReview` in `scripts/lib/review-risk.mjs` believes a check run only when:

- it has the name, the title and the app above,
- its `external_id` names a run of `.github/workflows/non-claude-review.yml` on the `pull_request_target` event (which runs the base branch's copy of the file) on this very head, and
- the log of that run's `review` job names exactly that check run, on exactly one line. A log that names none, or two (text a pull request got the job to print), or that cannot be read, names nothing.

Of the verdicts of a head, the latest run's counts, and the head passes only when that run ended in `success` and so did its verdict. One function does this, and the review script (`verdicts()`, the round memory, `queueBlock()`), the merge queue's `merge_group` job and `scripts/lib/enqueue-decision.mjs` (through `scripts/auto-enqueue.mjs`, which reads the logs) all call it. A forged check run, early or late, with a round state or without, citing a run or not, is no run's verdict, and cannot make a run succeed.

At the round limit the run that reached the limit ends without success, and its own verdict says a blocking finding is open after the last round. Nicklas's word is written as a green check that names that run and says `lifted`, so that GitHub's required check turns green. Nobody believes that check: the queue looks for his `merge <n>` comment or his Approve review itself, counted from the head's first verdict, and the enqueue decision always sends a head at the limit to him.

The jobs of the workflow name their permissions. Only the two that write a verdict (`review`, `merge-word`) have `checks: write`; the queue's job has `checks: read`. CI has `contents: read` and no write. `scripts/tests/workflow-permissions.test.mjs` is red when a workflow file names none, when CI or the queue's job can write, and when the review workflow can start on a `pull_request` event or check out the pull request's code.

A check run that an older script wrote has no log line behind it, so it no longer counts: a head that was reviewed before this change needs a push or a reopen to be reviewed again.

What this does not close, and was shown in the sandbox on 2026-12-10: the merge queue starts its job from the workflow file of the merge group, which is the pull request's own copy. A pull request that edits the queue's job (it runs the base commit's script, but the file that starts it is the group's) switches the job off, and the sandbox queue merged such a pull request. That is what `.github/**` being attention is for: the enqueue decision refuses anything under `.github/`, and it needs Nicklas's `merge <n>`. The ruleset can close it with a required-workflows rule (a setting for Nicklas). And GitHub's own required check is satisfied by a name, which is why the queue's job and the enqueue decision look behind it.

## Layers of a stack (harness-v2/75)

A pull request in a GitHub stack points at the layer below it, not at `development`. The review gate reads `pulls/<n>.stack` (the REST field, which GitHub fills in and a pull request cannot write) and changes four things. A pull request without `stack` is read exactly as before.

- **The base is the stack's base.** `baseOf()` in `scripts/lib/review-risk.mjs` gives `stack.base.ref`, and the review script reads every "from the base" file (the ADRs, the records a decided item links to) at that branch. The layer below is a branch an agent writes, so a decided section there is no more proof than one in the pull request itself. A stack that names no base is no review, and the queue refuses it: nothing falls back to the layer below. The workflow's `branches:` filter (`development`, `staging`, `production`) matches the stack's base, so a layer's review is started by it.
- **The own diff, not the previous head.** `pulls/<n>`'s diff and `pulls/<n>/files` are the layer's own, so the diff the model sees and the high-risk paths (`highRiskFiles`, the `High risk.` flag, the strict prompt) are judged per layer. A rebase of the layers below gives every layer above new commits, so the previous head is not in the layer's history. The round state therefore keeps `base`, the head of the layer below when the verdict was written (`pull.base.sha`, which is that layer's head, read in the sandbox on 2026-12-10), and the next review compares `compare/<base>...<previous head>` with the layer's diff now. The same own diff repeats the verdict (red or green, open findings listed) with no model and no new round. A changed own diff is the next round, and only the changed lines are marked as new. When GitHub no longer serves the old commits, or the round was written before the layer joined a stack and so kept no `base`, the whole diff is looked at and the round is counted.
- **Rounds are the layer's.** The round state names the pull request number, so three rounds are three per layer, never per stack. After the third red round a rebase with the same own diff calls no model either: the limit is a stop (ADR-0089), and only Nicklas's `merge <n>` on that layer takes it further.
- **A layer with no verdict is refused, with the way out.** The queue refuses a pull request whose head has no review, and one refused pull request refuses its whole merge group. For a layer the message says that no review ran on this head and that a push, a reopen or marking it ready for review has it reviewed. Those are the events the workflow runs on (`synchronize`, `reopened`, `ready_for_review`). A layer joined to its stack after it was opened can have none of them (the spike saw the middle layer of a stack get no `CI` run on its first head), and then its required check stays "expected" on the pull request and the queue names why.

Chosen, not measured: the workflow does not run on `edited` and there is no sweep that re-runs reviews. Whether joining a stack fires `edited`, or any other event, is not measured, and `edited` would also start a review (and, for a changed `Decided by Nicklas`, a round) on every description edit. The failure is closed and visible (a missing required check and the queue's reason), so a stack can wait but cannot pass without a review.

Not measured: the payload of `pull_request_target` and `issue_comment` for a middle layer. The script takes only the pull request number from the event and reads everything else from the REST API, so the payload's content does not matter to it; what matters is that the run starts. In the sandbox a run was created for a middle layer (so the branch filter matches the stack's base), but every `pull_request_target` run there ends in `startup_failure` with no job and no message, also a bare four-line workflow, so no payload could be read. The settings, rulesets and workflow files that the product repository has and the sandbox does not were looked for on 2026-12-10, and none differs. The REST values were read from the sandbox on that day, for the three layers of one stack:

| layer | `base.ref` | `base.sha` | `stack.base.ref` | `stack.base.sha` |
| --- | --- | --- | --- | --- |
| 1 (position 1) | `development` | the tip of `development` when the stack was made | `development` | the same |
| 2 (position 2) | `b1`, the layer below | the head of `b1` | `development` | the same |
| 3 (position 3) | `b2` | the head of `b2` | `development` | the same |

`stack.base.sha` is the stack's base when the stack was made: it does not follow `development`, so nothing uses it.

What this does not change: the enqueue workflow still refuses a pull request whose base is not `development` (a layer), and the queue still builds one merge group per layer. Putting a stack through the queue is a later ticket.

## Known limits

- The review model can be talked into approving by text in the diff. The prompt tells it to ignore instructions in the diff, and a high-risk diff is attention, but every diff rests on one cheap model plus `test`. Treat it as a proof that a non-Claude review happened, not as a guarantee.
- A model outage or a 402 (low OpenRouter balance) leaves the check at `action_required`. Push, reopen or re-run the workflow; do not bypass.
- The proof check shows that the cited line is real and that a reproduction is written down. It cannot run the reproduction, so it cannot tell a true one from a made-up one.
- A defect no added or removed line shows (a missing test, a binary file, a file mode) can only be a comment.
- The round state is read only from a check run that names a run of the review workflow on that head (see "Which check run is the verdict"). A workflow added to a pull request branch can still write a check run, but it is read neither as state nor as a verdict.
- The round count belongs to the pull request. A new pull request starts at round 1; opening one to escape the limit is against the rule, and nothing stops it.
- While `non-claude-review` is required with no bypass actor, GitHub will not queue a head whose check is not green. After the round limit, Nicklas's `merge <n>` is the decision; carrying it out needs a right only Nicklas has.
- A decided item and the `merge <n>` comment are proved by the GitHub account that wrote them, and agents on the T3 machines act under Nicklas's own login until harness-v2/44. So a comment from that account does not prove that Nicklas typed it, and an agent that holds the login can write the quote and the `merge <n>`; the script cannot tell. What is fail-closed already: the quote must be the whole comment (a footer or an attribution marker appended to it, as agents often do, makes it fail), and an item needs Nicklas's `merge <n>`. What is not: an agent can write the bare quote and the `merge <n>`. Only removing that login from agent machines closes the rest (the app section above).
- The script checks that the quote is Nicklas's. It cannot check that the author's one-sentence summary says the same; the reviewer is told that a decision covers only the quoted words, and Nicklas sees the item before writing `merge <n>`.
- Editing a description starts no new review (the workflow does not run on `edited`). A workflow file added or changed on a pull request branch does not change what is reviewed: the review workflow runs from the base branch, and such a file is read neither as state nor as a verdict. A changed workflow reaches the base branch only through a pull request under `.github/**`, which is an attention path and needs Nicklas's `merge <n>`. A changed `## Decided by Nicklas` section, or a quoted comment edited or deleted, makes the queue refuse the old verdict until a push or a reopen has the head reviewed again, as a new round. The rest of the description is not part of that proof.
- Attention paths live in two places (`CODEOWNERS`, `scripts/lib/review-risk.mjs`). A test keeps the risk list honest; keep CODEOWNERS in step by hand.
