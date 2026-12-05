# What a week of sessions asks of the harness

Status: findings and proposals, not approved. Covers sessions from 2026-11-28 to 2026-12-05, read mostly as messages; commands that ran were barely examined. Sources stay out of this file.

## Recurring problems and where each goes

| Problem | Remedy | Kind | Home |
| --- | --- | --- | --- |
| Red results that first appear in CI; stale built packages; local and CI Node versions differ | One local command that matches CI | script | ticket 12 |
| Sessions stop each other's processes, share a worktree or a simulator; tests fail under load | Deny, lease and queue | hooks, script | ticket 13 |
| Permission to push and open a pull request is asked for again and again | Given once at the start of a build | skill | ticket 02 |
| Old decision records read as current rules | Rules, choices and decisions | record, skills | ticket 11 |
| Harmless commands denied by hooks | Each false denial becomes a test case | hook tests | ticket 04, proposed |
| Each session writes its own mutation test script, some editing source in place | One script working in a copy | script | milestone 4 |
| App, admin and web changes reach merge without being seen running | `verify-*` with fixed setup; "not verified" holds the merge | skill, CI check | milestone 4 |
| `apps/web` has no verification suite | Add one | script | milestone 4 |
| A CI failure is fixed by guessing | Reproduce in CI's runtime first | skill | milestone 4 |
| Open pull requests that are green alone and wrong together | Review compares shared contracts | skill | milestone 4 |
| Dispatched runs and the merge queue are not followed to a result | Follow to a verdict | workflow | milestone 5 |
| A full redesign is built before the direction is chosen | Two or three cheap variants first | skill | milestone 2 |
| Claims stated without saying whether measured or guessed; "does not exist" without saying where it was looked for | Label the source | principle | milestone 2 |
| Specs, notes and screenshots exist only in an uncommitted checkout | List and hold | hook | below |

## Proposed hooks

Today the hooks run before shell commands, reads and searches. None runs before a file edit or when a session ends.

| # | Hook | When | What it does | Home |
| --- | --- | --- | --- | --- |
| H1 | Trust root edits | before a file edit or write | asks before a change to hooks, hook settings, workflows or factory settings; today only shell commands are guarded | ticket 04 |
| H2 | Shared database | before a shell command | denies running migrations against a shared lane | new ticket |
| H3 | Kill by name | before a shell command | denies stopping processes by name or pattern | ticket 13 |
| H4 | Worktree holder | before the first change | stops a second session in a held worktree | ticket 13 |
| H5 | Simulator lease | before a shell command | denies shutting down or erasing a held simulator | ticket 13 |
| H6 | Checked before push | before a push | requires a result from the local check command for the current head | after ticket 12 |
| H7 | New effort files | before a push | while the repository is public, asks before effort files are published for the first time | new ticket |
| H8 | Unsaved work | at session end and before a worktree is removed | lists uncommitted specs, tickets and evidence; holds the removal | new ticket |

Not hooks but CI checks: record names (ticket 11), a screenshot or an accepted "not verified" on a change to a screen (milestone 4).

## Before more hooks

Measured on Windows 2026-12-05: the 15 command hooks take 6.9–7.0 s per shell command, and 13.3–13.5 s when a PowerShell command is read twice. Each hook added to the same runner adds to every command. Make the runner answer quickly (see the triage proposal from ticket 00) before H2, H3, H5, H6 and H7 are added.
