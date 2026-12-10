# The publish gate

Before text reaches the public repository, a fresh model reads exactly that text against `docs/agents/publish-policy.md` and answers allow or stop (repo-boundary/03). It lowers the risk of an accidental publication; it does not remove it. The paths check of `.claude/hooks/private-paths.mjs` still comes first and is deterministic.

The module is `.claude/hooks/publish-gate.mjs`, its models, their reasoning setting (GLM 5.3 Flash cannot run without reasoning) and its limits are `.claude/hooks/publish-gate.json`. The calls go to OpenRouter with data collection denied.

## What it judges

| Route | Text the judge gets | Stops with |
| --- | --- | --- |
| `git push` (`.githooks/pre-push`, after the paths check) | the ref names, and for each commit the remote does not hold: its message and its added lines | exit 1, nothing pushed |
| `gh pr create/edit/comment/review/merge`, `gh issue create/edit/comment`, `gh release create/edit`, `gh pr/issue close/reopen --comment`, and `gh api` writes, through the Bash, PowerShell and Monitor tools | the command as written, with the files it takes its text from (`--body-file`, `-F`, `--input`, `-f key=@file`) | exit 2 |
| The T3 tools `pull_request_create`, `pull_request_update`, `pull_request_respond`, `pull_request_review`, `create_issue`, `comment_on_issue` | the title, the body and each line comment | exit 2 |

The judge's whole input is the policy as the system message and the text as the user message. Nothing else: no path, no author, no session, no reasoning. Text that addresses the judge stays data. Its answer must be exactly one JSON object; anything else is unclear.

A write to a repository in `private-paths.json`'s `privateRepos` is not judged. An empty text is not sent to a model.

## When it stops

- The judge answers stop, cannot run (no key, no network, an error), is too slow (`callSeconds`, `totalSeconds`), answers unclearly, or the text is too large (`chunkChars` times `maxChunks`): nothing is published. A model that could not run hands over to the next one in `models`; an unclear answer does not.
- A text file that a `gh` command takes its text from and that cannot be read, or text from standard input (`--body-file -`): nothing is published.
- The stop says what was found and what to change. Private material is written with `node scripts/private-home.mjs`.

## Nicklas's way past it

Only Nicklas publishes text the gate stopped. A stop keeps the text under the checkout's git directory. In his own terminal:

```
node .claude/hooks/publish-gate.mjs allow          # lists what was stopped, with its text
node .claude/hooks/publish-gate.mjs allow <id>     # lets exactly that text through
```

`allow <id>` is refused in a Claude Code session, as `guard-files.mjs allow` is, and refuses an id nothing was stopped for. A text that differs by one character has another id and is judged again. Like the guard files check, this cannot stop a command that writes the records in the git directory itself.

## Not covered

- Text typed on GitHub's web pages, and anything pushed or posted from a machine without the hooks or without `core.hooksPath` set.
- A `git push` that the T3 tool `pull_request_create` runs for the thread: whether git's hooks run there is not verified.
- The content of binary files, and text a file holds that is not added by a commit (a file that is already public).
- `gh gist`, `gh repo`, `gh label`, `gh project`, `gh workflow` and other `gh` commands; the text of labels, reviewer names and branch names in T3 tool calls (a branch name in a push is judged).
- The `mcp__kc-read__*` tools and any code that calls GitHub through its own HTTP client or SDK.
- A body that a shell builds from another command (`--body "$(cat file)"`, `$VAR`): the judge sees the command, not what the shell puts in. The same goes for a `gh` subcommand a shell builds (`gh pr $VERB`) and a `gh` alias: they are not seen as writes.
- A judge that is wrong. The measured rate is in the report named in the pull request of repo-boundary/03.

## Measuring

`node scripts/publish-gate-measure.mjs <folder> [--model <id>]... [--only <kind>]` runs a labelled set through the same judge and prints hit rate, wrong stops, seconds and tokens. The set is kept in the private repository under `tracker/repo-boundary/publish-gate-set/`, never here: its cases hold the very material the policy keeps private. A case is a markdown file with `label: stop|pass`, `kind: ...`, a line `---` and the text. A case the judge could not answer is counted as an error, neither a hit nor a wrong stop.

The numbers per model are in `report-<date>.md` next to the set. Which model judges, and which wrong-stop rate is acceptable, is Nicklas's decision on those numbers.
