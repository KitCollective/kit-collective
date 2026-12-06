---
name: reap-worktree
description: After Nicklas has merged a ticket's PR, verify the ticket worktree branch is on origin/integration, then remove the worktree and delete the merged remote branch. Use when /land succeeds or cwd is a worktree for a merged ticket.
---

# Reap worktree

Load `factory.config.json` then `WORKFLOW.md`. Resolve names from [../_shared/factory.md](../_shared/factory.md).

**Worktree reap** is the post-land hygiene pass: confirm the ticket branch is on `origin/<lanes.integration>`, then drop the local ticket worktree and the merged remote branch so Desktop checkouts do not pile up.

This skill is Desktop / Cloud Agent hygiene. Details: [references/paths.md](references/paths.md).

## Factory twist

- Run only after the ticket is `merged` (merge SHA on `origin/<lanes.integration>`) or when the human explicitly names a merged ticket.
- Never reap while the ticket is `in-progress`, `built` with an open PR, or `needs-decision`.
- Never push to `lanes.staging` or `lanes.production` from this skill.
- `/issue-session` and `/land` follow this skill by reading it — they do not slash-invoke it.

## Inputs

Collect from the message or cwd:

1. **Ticket** — `<effort>/NN` (optional if cwd path or branch name implies it).
2. **Merge SHA** — from the ticket's `## Notes` or `gh pr view --json mergeCommit` (optional; inferred when missing).
3. **Worktree path** — default: current workspace root if it is a ticket worktree; else discover via `git worktree list`.

If ticket, worktree, and branch cannot be resolved, ask once.

## Process

### 1. Load context

- Read the ticket: `Status: merged` (or the human explicitly overrides after verifying merge).
- Take merge SHA and branch name from its `## Notes` or `gh pr view`.
- `git worktree list` from the **main** repo (see [references/paths.md](references/paths.md)).

### 2. Verify landed

Fetch once: `git fetch origin <lanes.integration>`.

**Green** when all hold:

1. Merge SHA (or PR merge commit) is contained in `origin/<lanes.integration>`:  
   `git merge-base --is-ancestor <sha> origin/<lanes.integration>`
2. Ticket branch tip is an ancestor of `origin/<lanes.integration>` (merge commit or fast-forward path):  
   `git merge-base --is-ancestor <branch-tip> origin/<lanes.integration>`
3. Worktree working tree is clean: `git status --porcelain` empty.

If (1–2) fail → **stop and fix** (step 3). If (3) fails → stash wanted edits, then re-verify; do not `--force` remove unless the human asked to discard local edits.

### 3. Fix path (not landed)

Fix only what the evidence supports — never widen scope.

| Situation | Action |
| --- | --- |
| PR merged but local `origin/<integration>` stale | `git fetch origin <lanes.integration>` and re-check step 2 |
| PR not merged | Stop — it waits for Nicklas (or resume `/issue-session`); do not reap |
| Unpushed commits on the ticket branch; PR open | Push branch, finish review/land; do not reap |
| Ticket says `merged` but SHA not on integration | Stop — comment on the PR and record it under `## Notes`; set `built` or `in-progress` if you own the pipeline |
| Dirty worktree with wanted edits | Stash or commit on the ticket branch, push if needed, then re-verify |

Re-run step 2 after a fix. Stop after two failed verify cycles and record the blocker under `## Notes`.

### 4. Reap (landed + clean)

From the **main** repo (not from inside the ticket worktree if hooks block push/remove there):

1. Note branch name bound to the worktree (`git worktree list`).
2. `git worktree remove <worktree-path>` — add `--force` only when status is clean and remove refuses a locked path after closing editors.
3. If the directory remains, delete it only when `git worktree list` no longer registers it.
4. Delete the remote ticket branch when fully merged:  
   `git push origin --delete <branch>`  
   Skip when the branch is `lanes.integration`, default branch, or still referenced by an open PR.
5. In the main repo: `git checkout <lanes.integration>` && `git pull --ff-only origin <lanes.integration>`.

Report: worktree path removed, remote branch deleted or skipped (with reason), main repo now at integration SHA.

## Completion

Done when verify is green, the ticket worktree is gone from `git worktree list`, and the human has a one-line summary (integration SHA, deleted branch or skip reason).

If Cursor workspace root was the reaped worktree, tell the human to open the main repo path — do not leave them in a deleted directory.
