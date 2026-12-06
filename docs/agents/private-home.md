# The private home

Private material (product planning, tickets, research, business, legal, infrastructure) lives in the private repository, never in this public checkout. `factory.config.json` names it once, under `private`: the repository, its branch, and its local folder. The folder lies outside this checkout and every worktree of it.

## At session start

`.claude/hooks/private-home.mjs` clones the folder when it is missing, else brings it up to date, and prints where it is. When it cannot (offline, no access, a local conflict) it says so and why; work that does not need the private repository goes on. It never blocks the session.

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

Two sessions may write at the same time. On one machine a lock in the folder's `.git` lets one write at a time; a lock older than two minutes is taken over. Across machines, a push that loses the race is rebased onto the remote and pushed again, up to five times. When two sessions changed the same lines, the second is told `conflict: <paths> changed on origin`, its commit is undone and its change stays uncommitted in the folder, to merge by hand and commit again. Nothing is resolved for you.

Exit: 0 done, 1 not done (the reason on stderr: `busy`, `conflict`, a failed git command), 2 usage.

## Tests

`KC_PRIVATE_REMOTE` and `KC_PRIVATE_DIR` point the script and the hook at another repository and folder; the tests use a local bare repository. `KC_PRIVATE_LOCK_WAIT_MS` shortens the wait for the lock.
