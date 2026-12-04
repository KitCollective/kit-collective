# Worktree paths

## Desktop

Ticket sessions use a linked checkout of the main repo, for example:

```text
~/Projects/kit-collective                          # main repo — git worktree commands run here
~/Projects/kit-collective-wt/<name>                # ticket worktree
~/Projects/kit-collective/.claude/worktrees/<name> # ticket worktree made by Claude Code
```

Discover:

```bash
git -C ~/Projects/kit-collective worktree list
```

The main repo owns worktree registration even when the agent cwd is the ticket tree.

## Branch names

Resolve the branch from the linked PR's head — not from guessing it from the ticket reference.
