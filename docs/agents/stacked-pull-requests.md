# Stacked pull requests

Tickets that wait on each other can be built as a GitHub stack: one pull request per ticket, each layer's base is the branch of the layer below, and GitHub holds the order, the required checks and the merge queue of `development` for every layer. A person rebases nothing. The means is `gh stack`; the intent is ADR-0084 points 7 to 10. This page is the working rule; `WORKFLOW.md` and a new ADR follow in a later ticket.

## One door

An agent touches a stack only through `node scripts/stack.mjs`. The hooks deny the same commands when they are typed directly (`.claude/hooks/block-stack-commands.mjs`, see `docs/agents/error-ratcheting.md`).

The hook is a routine check against the normal path, an agent that writes the command out. It is **not a security boundary**. A command whose words are built while it runs is not read: a variable or a substitution as the command (`$CMD`, `sudo $CMD`, `sudo timeout 60 $CMD`), `eval`, a pipe into a shell (`echo $CMD | bash`), `bash < script.sh`, `bash -c "$CMD"`, `ssh host "$CMD"`, `pwsh -Command "$CMD"`, a code flag with the code in a variable (`node -e "$CODE"`, `php -r "$CODE"`, `deno eval "$CODE"`), or a flag before `exec` (`pnpm --filter x exec $CMD`). These are known limits, each pinned by a test that shows the form is not denied. Behind the hook stand the ruleset, the required checks, the merge queue and CODEOWNERS of `development`, which hold for every layer of a stack (harness-v2/73); they are the real guard.

| Verb | What it does | `gh stack` call |
| --- | --- | --- |
| `add <effort>/<NN> --ticket-file <path>` | Runs the start rules on the ticket file, then makes the layer branch `stack/<effort>-<NN>`: the bottom layer from `origin/development`, any other on top of its `Stack-parent`'s branch, which must be checked out | `init --base development <branch>`, `add <branch>` |
| `submit [--open]` | From the top layer: refuses when a layer rewrites lines of the layer below, then pushes, opens the pull requests (drafts unless `--open`) and links the stack | `submit --auto` |
| `rebase [--continue \| --abort]` | After a fix in a lower layer: moves the layers above onto it | `rebase` |
| `push` | Pushes every unmerged layer, leased and atomic | `push` |
| `merge <pr>` | Puts every layer up to `<pr>` in the merge queue, when each is open, not a draft, on the right base and green on its required checks | `merge <pr> --yes` |
| `status` | The layers of this branch's stack with their pull requests | none (git and `gh pr list`) |

What the door holds, whatever the caller asks:

- `gh stack` is `github/gh-stack` at the tag in the script (`PIN`), and the binary on disk has the SHA-256 GitHub published for that asset. Anything else is refused. The extension is installed by a person, pinned: `gh extension install github/gh-stack --pin v0.3.0`. `GH_STACK_NO_UPDATE_NOTIFIER=1` is always set, and `GH_STACK_NO_ATOMIC` is cleared.
- At most `stack.maxLayers` (`factory.config.json`, three) unmerged layers in one stack. A number counts only once it is also on `origin/development`: the pull request that raises it cannot enable itself. Lowering it counts at once. A layer count is read from git (the unmerged `stack/*` branches built on one another), also after a fix has moved a lower layer.
- Every layer branch is `stack/<effort>-<NN>`. The door refuses a protected branch (`development`, `staging`, `production`, `main`, `master`, `release/*`) as the current branch, and a branch that `gh stack` tracks that is not a layer.
- `push` and `submit` refuse when someone else moved a layer on origin since this checkout last fetched it; `rebase` refuses when origin has commits on a layer that this checkout lacks. `gh stack` itself pushes with an explicit lease per branch.
- A ticket that is attention is never a layer: `Risk: high`, a `Risk:` line that says attention, or a `write-scope:` that can reach a high-risk path (`scripts/lib/review-risk.mjs`, so `scripts/**` and `.github/**` count).

## When to stack, and when not

Stack when all of these hold:
- the ticket depends on another ticket's change (`Stack-parent: <effort>/<NN>` in its header, and the parent is `built` with green required checks);
- the two tickets change different lines (the same files are fine). A `write-scope:` entry may name lines, `path:from-to`, and two entries that share a line refuse the start; `submit` also compares the real diffs;
- neither is attention (hooks, gates, CI, auth, data, privacy, money, copy and design, ADRs and agent files, anything Nicklas flags);
- the stack stays at three layers.

Run in parallel as ordinary pull requests when the tickets are independent. Run in series, the later ticket starting when the earlier is `merged`, when a ticket is attention, when the tickets change the same lines, or when the parent is not green. Never merge `development` into a layer: it breaks the stack. A conflict that `rebase` cannot solve stops the door; a person decides.

## The start check

`node scripts/ticket-startable.mjs <ticket file>` reads two optional headers:

- `Stack-parent: <effort>/<NN>`. The ticket may start when its parent is `built` and the parent's pull request (`stack/<effort>-<NN>`) has green required checks; the parent need not be `merged`, so it is not listed in `Blocked by` as a merged blocker. Each refusal has its own reason: a fourth layer, an attention ticket in the stack (child or parent), a parent or child in the private repository, a `write-scope:` that shares lines with the parent's, a parent that is not green, a parent that is not `built`, a parent that is missing or loops.
- `Repository: <owner/repo>`. Absent means this repository. A ticket that builds in another repository, the private one included, is never in a stack.

## What is not proven yet

The extension is not installed by this change. Everything above was tested against a fake `gh` and a throwaway git repository; the first real stack is a pilot after the guard is merged and `gh stack` is installed. Open until then: the structure of the extension's state file (the door reads only the strings in it, never its structure); whether `gh extension list` prints the repository and tag in the columns the door reads; the exact location of the extension binary on each machine; whether `submit --auto --open` marks layers ready as the README says.
