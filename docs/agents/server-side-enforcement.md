# Server-side enforcement for autonomous agents

Goal: T3 agents run with full access on t3-kc and the PC, and the merge rules hold even if an agent ignores a hook. Hooks and `AGENTS.md` rules guide an agent; GitHub decides what can merge. This is an attention item (branch protection, gates, agent files, secrets): nothing here is live until Nicklas applies it.

## What GitHub enforces after this change

| Rule | Where | Agent can switch it off? |
| --- | --- | --- |
| No direct push, merge queue, required `test` | ruleset `lane-development` (already live) | No: no bypass actors, and the token has no admin right |
| `test` and `non-claude-review` must come from the GitHub Actions app (`integration_id` 15368) | ruleset | No: a commit status or check posted with a token does not count |
| `non-claude-review`: GLM 5.3 Flash approves the current head; a high-risk diff also needs DeepSeek V4.1 Flash | `.github/workflows/non-claude-review.yml`, `scripts/non-claude-review.mjs` | No: runs from the base branch with a repo secret, never from PR code |
| Queue re-checks the proof for every PR in the merge group | same workflow, `merge_group` job, runs the base-commit script | No |
| Attention paths need Nicklas's approval | `.github/CODEOWNERS` + `require_code_owner_review` | No: a PR that edits CODEOWNERS or the workflow is itself owned by Nicklas |
| A new push dismisses approvals | `dismiss_stale_reviews_on_push` | No |

What this does not cover: attention categories that are not paths (user-facing copy, money, legal text, `needs-decision`, #676). Those stay a policy rule: wait for Nicklas's exact `merge <n>`.

## Apply (Nicklas, in this order)

1. Add the Actions secret `OPENROUTER_API_KEY` (repo Settings, Secrets and variables, Actions). Use a key with a spend cap. The workflow asks OpenRouter not to use providers that log or train on prompts.
2. Merge the PR that adds this file. Let `non-claude-review` run once on a PR so the check exists.
3. Apply the ruleset: `gh api -X PUT repos/KitCollective/kit-collective/rulesets/21607982 --input .github/rulesets/lane-development.json`. If the check is required before the workflow exists, every PR blocks, so do step 2 first.
4. Replace the T3 machines' GitHub login with the token below, then check that `gh api repos/KitCollective/kit-collective/rulesets` answers 403 from a machine.

`lane-staging` and `lane-production` stay as they are: promotion PRs are too large for an automated review, and production already needs an approval.

## Tokens for the T3 machines

One fine-grained token per machine (t3-kc, PC), or better one machine account `kc-agent` with write role. A token owned by Nicklas makes him the author of every agent PR, and GitHub does not let an author approve their own PR, so a code-owner approval would deadlock.

| Env variable | Holds | Permissions |
| --- | --- | --- |
| `GH_TOKEN` | the machine's fine-grained token, repo `KitCollective/kit-collective` only | Contents RW, Pull requests RW, Issues RW, Actions R, Metadata R |
| `OPENROUTER_API_KEY` (machines, Pi) | already in Pi's `auth.json`; t3-kc still lacks it | n/a |
| `OPENROUTER_API_KEY` (GitHub Actions secret) | the key for the CI review | n/a |

Never grant: Administration, Workflows, Secrets, Variables, Environments, Commit statuses write, Checks write. Without Workflows the token cannot even push a change to `.github/workflows`. No classic token, and no `gh auth login` session of Nicklas's account on these machines: that one is admin. The private repo gets no token on t3-kc or the PC (Mac only).

Nicklas creates the tokens and enters the values himself. Never in chat or git.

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

## Known limits

- The review model can be talked into approving by text in the diff. The prompt tells it to ignore instructions in the diff, and a high-risk diff needs two labs plus Nicklas's approval, but a normal diff rests on one cheap model plus `test`. Treat it as a proof that a non-Claude review happened, not as a guarantee.
- A model outage or a 402 (low OpenRouter balance) turns the check red. Re-run the workflow; do not bypass.
- Attention paths live in two places (`CODEOWNERS`, `scripts/lib/review-risk.mjs`). A test keeps the risk list honest; keep CODEOWNERS in step by hand.
