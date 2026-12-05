# 00 · The guards hold on Windows

Status: ready
Milestone: 1. Foundation
Blocked by: none
write-scope: .claude/**, .cursor/hooks/**, .cursor/hooks.json, scripts/tests/**, docs/agents/**, .scratch/harness-v2/**, .scratch/triage/**
Stories: 9

## What to build

What a guard forbids in Bash it also forbids in every other tool that runs a shell command, and the guard on the scenario holdout holds for Windows paths. Guards only get stricter. Nothing moves; ticket 04 moves the hooks later.

## Acceptance criteria

- [ ] The ratchet hooks and the holdout guard run for every tool that runs a shell command: Bash, PowerShell and Monitor. The auto-approval hook still runs for Bash only. Proof: a test of the settings file.
- [ ] On Windows the ratchets run under Git Bash whatever shell the session used, and ordinary PowerShell commands are allowed. Proof: tests, and a local Windows run in the pull request.
- [ ] No shell command can delete, move, rename, empty or overwrite the hook files, the hook list, the hook settings, the files under `.claude/hooks/`, or a folder that holds them, with either path separator and through the built-in PowerShell aliases. Proof: tests.
- [ ] Every ratchet that denies a command in Bash denies its PowerShell spelling: `.exe` and `.cmd` suffixes, backslashes, `$env:`, mixed case and `Set-Location`. Proof: at least one test per ratchet; any that cannot is named in the pull request with the reason.
- [ ] The holdout guard denies Read, Grep and shell calls that reach the holdout, with Windows and POSIX paths, and its exception for the Scenario CLI does not let a PowerShell expression read a file. Proof: its tests, with PowerShell cases.
- [ ] All hook tests and holdout guard tests pass in CI and in a local Windows run shown in the pull request, and a denial on Windows shows its reason.
- [ ] Every command denied before is still denied. Proof: the existing tests, changed only where they require the narrower settings.
- [ ] In a new Claude Code session on Windows, a harmless PowerShell command that a ratchet forbids, such as printing the text of a forbidden git command, is denied with its reason.

## Seams

Hook tests; `scripts/tests/holdout-guard.test.mjs`; a fresh Claude Code session on Windows.

## Notes

Risk: high. This is the trust root.

Needs you: allow the edits to hooks and settings.

Seen 2026-12-05: the hook matchers in the Claude Code settings name `Bash`, `Read` and `Grep` only. Adding names is not enough: the holdout guard decides only on `Bash`, `Read` and `Grep`, and the patterns that protect the hooks describe Bash commands and the old hook folder.

Seen 2026-12-05 on Windows: 5 of 15 holdout guard tests fail, and reads and searches inside a holdout clone are allowed. Cause, read from the code: resolved Windows paths use backslashes and the guard splits paths on `/` only.

Seen 2026-12-05 on Windows: 47 of 58 hook tests pass. The 11 failures are all in the guard against pushing a branch that is behind, where the verdict cannot be read. Probable cause, not confirmed: Windows paths break the JSON. The ratchet runner treats an unreadable verdict as a denial.

Seen 2026-12-05 on Windows: `bash`, started by Node from PowerShell, is the Linux subsystem's shell; from Git Bash it is Git's.

Seen 2026-12-05 on Windows: one harmless Bash command took about 6 seconds to pass all ratchet hooks (a single measurement). The other shells will pay the same.

CI runs on Linux only.
