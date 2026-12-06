# The private home

Private material (product planning, tickets, research, business, legal, infrastructure) lives in the private repository, never in this public checkout. `factory.config.json` names it once, under `private`: the repository, its branch, and its local folder. The folder lies outside this checkout and every worktree of it.

## At session start

`.claude/hooks/private-home.mjs` clones the folder when it is missing, else brings it up to date, and prints where it is. When it cannot (offline, no access, a conflict, another session writing) it says `not up to date` and why; work that does not need the private repository goes on. It never blocks the session: it waits at most five seconds for another session's lock, then says `busy`.

## One way in

All reads and writes go through one script:

| Command | Does |
| --- | --- |
| `node scripts/private-home.mjs where` | Prints the local folder |
| `node scripts/private-home.mjs fetch` | Clones or brings the folder up to date |
| `node scripts/private-home.mjs read <path>` | Brings the folder up to date and prints the file |
| `node scripts/private-home.mjs write <path> --from <file> -m <message>` | Writes the file (stdin without `--from`), commits and pushes it |
| `node scripts/private-home.mjs commit -m <message> <path>...` | Commits files you edited in the folder and pushes them |

Paths are relative to the private folder; a path outside it is refused (exit 2).

Two sessions may write at the same time. On one machine a lock in the folder's `.git` lets one write at a time; a lock older than two minutes is taken over. Across machines, a push that loses the race is rebased onto the remote and pushed again, up to five times. When two sessions changed the same lines, the second is told `conflict: <paths> changed on origin`, its commit is undone and its change stays uncommitted in the folder. The next `fetch` (or session start) merges it with origin's text and leaves conflict markers in the file; from then on every command says `conflicted` and names the file. Edit the file to the text you want and `commit` it: a file that still holds markers is never committed. Nothing is resolved for you.

`fetch`, `read`, `write` and `commit` refuse a folder git left half done as `unfinished` and push nothing. Each of these states has its own test: `rebase-merge` or `rebase-apply` in its `.git` (a stopped rebase, or a stopped `git am`), `MERGE_HEAD`, `CHERRY_PICK_HEAD`, `REVERT_HEAD`, a detached HEAD, another branch checked out, and an `index.lock` left behind. Paths are checked where they resolve on disk, comparing names the way the file system does; the folder's own `.git` is outside.

Exit: 0 done, 1 not done (the reason on stderr, labelled `busy`, `unreachable`, `conflict`, `conflicted` or `unfinished`), 2 usage.

## Tests

`KC_PRIVATE_REMOTE` and `KC_PRIVATE_DIR` point the script and the hook at another repository and folder; the tests use a local bare repository. `KC_PRIVATE_LOCK_WAIT_MS` shortens the wait for the lock.
