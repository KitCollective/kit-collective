# The private home

Private material (product planning, tickets, research, business, legal, infrastructure) lives in the private repository, never in this public checkout. `factory.config.json` names it once, under `private`: the repository, its branch, and its local folder. The folder lies outside this checkout and every worktree of it.

## What cannot be written or pushed here

The private categories are listed once, in `.claude/hooks/private-paths.json`: a public prefix, the place in the private repository that takes it, and whether files already on `development` may still change. They are tickets, triage, specs, business, research, architecture, legal, security, infrastructure and operations notes, reports, snapshots, and newly captured pages in the seed and ingest fixtures. Adding a category is one line in that file.

| Where | What happens |
| --- | --- |
| An editing tool (Write, Edit, MultiEdit, NotebookEdit) on a listed path in a public checkout: this checkout, a worktree of it, or a clone with a remote that names the public repository | Denied, naming the place to use: `node scripts/private-home.mjs write <private path> --from <file> -m <message>` |
| `git push` of a commit that adds or changes a listed path, from an agent or a plain terminal (`.githooks/pre-push`, enabled by `pnpm install`, which sets `core.hooksPath`) | The push stops before anything leaves the machine, and the paths and their private places are printed |

- **While the public tracker exists.** `.scratch/` and the three fixture folders are listed with "current files may change": a file that is on `development` can still be edited and pushed, a new file in them cannot. That includes new tickets and triage files: they go to `tracker/triage/` or `product/specs/<effort>/` in the private repository. Deleting is never stopped.
- **History counts.** The hook reads every commit that the remote does not hold, so a commit that adds a file and a later one that removes it still stops the push. Take the file out of the commits, for example with a fresh branch from `origin/development`.
- **Every remote but one is public.** Only a GitHub URL of a repository in `privateRepos` of the list is exempt; a mirror, a fork or a path that only looks like it is checked.
- **It cannot run, it stops.** A broken list, no `node` on the `PATH`, a remote that does not answer or a ref that is not a commit stops the push. Nothing in CI is part of the stop.
- **Skipping it.** `--no-verify` on a push, any `core.hooksPath` write but the plain install `git config core.hooksPath .githooks`, `PATH` or `NODE_OPTIONS` on a push line, and shell commands that remove, empty, move, overwrite or `chmod` `.githooks` or `.git/config` are denied; the guard files check also watches `.githooks/**`. Before a push from a public checkout, the hook of that checkout must be the `.githooks/pre-push` that `origin/development` holds, and executable, or the push is denied with the command that installs it (`git config core.hooksPath .githooks`).
- **Not covered.** A file written by a shell command is stopped at the push, not at the write. Pushes from a clone that is not public by its remote's URL, from an old branch of a person's terminal that predates the hook, or by GitHub's API and web pages are not seen. Text inside a file at an unlisted path is the publication judge (repo-boundary/03). Third-party material in documents at other paths (a legal assessment in `docs/adr/`) is not found by path.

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
