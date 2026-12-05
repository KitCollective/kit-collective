# 00 · The guards hold on Windows

Status: merged
Milestone: 1. Foundation
Blocked by: none
write-scope: .claude/**, .cursor/hooks/**, .cursor/hooks.json, scripts/tests/**, docs/agents/**, .scratch/harness-v2/**, .scratch/triage/**
Stories: 9

## What to build

What a guard forbids in Bash it also forbids in every other tool that runs a shell command, and the guard on the scenario holdout holds for Windows paths. Guards only get stricter. Nothing moves; ticket 04 moves the hooks later.

## Acceptance criteria

- [ ] The ratchet hooks and the holdout guard run for every tool that runs a shell command: Bash, PowerShell and Monitor. The auto-approval hook still runs for Bash only. Proof: a test of the settings file.
- [ ] On Windows the ratchets run under Git Bash whatever shell the session used, and ordinary PowerShell commands are allowed. Proof: tests, and a local Windows run in the pull request.
- [ ] Every spelling in the tests of `protect-ratchet.sh` that would delete, move, rename, empty or overwrite the hook files, the hook list, the hook settings, the files under `.claude/hooks/`, or a folder that holds them, with either path separator and through the built-in PowerShell aliases, is denied. A further spelling found later is filed as a finding and does not block this ticket. (Changed by Nicklas on 2026-12-05 from "no shell command can": matching command text cannot hold that.)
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

### Plan
- Steps and seams below. The two runners are `.claude/hooks/cursor-ratchet.mjs` and `.claude/hooks/holdout-guard.mjs`. One pure normaliser feeds both. Ratchets run on the original command and on its normalised form, and either one can deny. Each ratchet's regex stays as it is. Only `protect-ratchet.sh` gets new patterns, and `block-push-behind-development.sh` gets a JSON fix.
- Roles: (none: hooks and their tests are factory tooling. `devops` owns Actions, Coolify, EAS and lane secrets, and `frontend` and `backend` do not apply. The implementer owns every file.)
- Start decision: plan=true (the write-scope spans more than one app or package); overruled: no. The ticket's own risk is high (trust root), which also calls for a plan.

Settled from the code and this machine (2026-12-05, Git Bash, Claude Code 0.3.321 SDK):
- **How the hook runs.** Claude Code runs the settings command `node "$CLAUDE_PROJECT_DIR/..."` through its own shell. In this session `$CLAUDE_PROJECT_DIR` expanded and a Bash call was denied with its reason, so the outer command already works on Windows. The weak point is inside the runner: `spawnSync("bash", ...)` (cursor-ratchet.mjs:19) takes whichever `bash` comes first on the inherited PATH. Under Git Bash `which -a bash` gives `/usr/bin/bash` first, with `C:\WINDOWS\system32\bash` (the Linux subsystem) and `WindowsApps\bash` after it. From a PowerShell-started process the Linux subsystem can win.
- **What the Linux subsystem's bash does.** Measured by running `block-dangerous-git.sh` through `C:/Windows/System32/bash.exe`. The checkout has CRLF endings (`core.autocrlf=true`, no `.gitattributes`, `git ls-files --eol` gives `i/lf w/crlf`), so the script fails with `$'\r': command not found`. Its last stdout line is not a verdict, so the runner denies **every** command with "Ratchet hook gave no verdict". That fails closed, but no ordinary command can get through. Fix: on win32 the runner picks Git Bash itself and never uses PATH.
- **Why the push-behind verdict is unreadable.** I ran its test on Windows: 11 failures. 8 are `invalid`, because `deny()` (block-push-behind-development.sh:14) puts the message into JSON by string interpolation. The message contains `${DIR}`, which on Windows is `C:\Users\...` (from `path.resolve` or the payload `cwd`). `\U` is not a valid JSON escape, so the runner can show no reason. 3 are `allow` where `deny` is expected: (d), (d2) and (d3) use `git -C C:\...\stale` or `cd C:\...`. The script's tokenizer treats `\` as uncertain and falls back to the base dir. The test from cwd (h) passes because `$PWD` is `/c/...` with forward slashes. Fixing the JSON fixes the 8. The normalised pass (`\` becomes `/`) fixes the other 3.
- **Shell tools and their payload field.** The tools are `Bash`, `PowerShell` and `Monitor`, and all three put the shell text in `tool_input.command`. Monitor can instead carry `tool_input.ws` (a WebSocket, no shell), which has no command and is allowed. The ratchet scripts already read `j.command ?? j.tool_input?.command`, so they need no change to read the field.
- **Which ratchets PowerShell spellings reach.** All 15 match regexes on the command text, so each one is reachable through `git.exe`/`GIT`, `& "C:\...\git.exe"`, backslash paths, `$env:X=`, `Set-Location`/`sl`/`pushd` and the cmdlet aliases. Three cases need more than a rename. `block-pi-ci-sleep` needs `Start-Sleep -Seconds N` turned into `sleep N`. `block-reward-hacks` needs `Remove-Item -Recurse -Force` (or the short forms `-r`/`-rec`/`-fo`) turned into `rm -rf`. `block-seed-substitute-db` needs `$env:DATABASE_URL = "postgresql://localhost..."` turned into `DATABASE_URL=postgresql://localhost...`. `block-danish-code-identifiers` and `block-migration-prefix-collision` only need `git add|commit` to be seen; the rest of their work is git in the repo, which runs the same under Git Bash.
- **Why not loosening holds.** The original payload is always evaluated unchanged, and the normalised copy is an extra pass whose deny also counts. When normalising changes nothing, the second pass is skipped, so plain Bash costs no more time.

**Context map**
| File or symbol | Why it matters | Seam or criterion |
| --- | --- | --- |
| `.claude/settings.json` `hooks.PreToolUse[].matcher` | Today: ratchet `Bash`, holdout `Read\|Grep\|Bash`, auto-land `Bash`. Becomes `Bash\|PowerShell\|Monitor`, `Read\|Grep\|Bash\|PowerShell\|Monitor`, `Bash` | AC1: settings test |
| `.claude/hooks/cursor-ratchet.mjs` (whole file, `spawnSync("bash")` l.19, verdict parse l.22) | Runner. Gets Git Bash resolution on win32 and the second normalised pass. Its top-level code must sit behind an `argv[1]` main guard (the way `auto-land-allow.mjs:93` does it) so tests can import the pure parts | AC2, AC4, AC6, AC8 |
| new `.claude/hooks/shell-command.mjs` | `normalizeShellCommand(text) → string` (pure, no I/O), plus `SHELL_TOOLS = ["Bash","PowerShell","Monitor"]`. Used by both runners. It sits in `.claude/hooks/` because both callers are there and ticket 04 moves `.cursor/hooks` later | AC3, AC4, AC5 |
| `.claude/hooks/holdout-guard.mjs` `inHoldout` l.38, `decide` l.88, `isScenarioCli`/`CHAINING` l.54-60, `decideBash` l.62 | Splits on `/` only, which explains the 5 Windows failures. `decide` has no `PowerShell`/`Monitor` case. The CLI exception returns before the word scan, so a PowerShell `( )`, `$( )`, `@( )`, `{ }` or `$x` in the CLI line is never checked | AC5 |
| `.cursor/hooks/protect-ratchet.sh` `PATTERNS` l.29 | Covers only rm/mv/truncate/`>` of `.cursor/hooks*`, and is case-sensitive. Must also cover `.claude/hooks/`, `.claude/settings*.json`, `.cursor/hooks.json`, the folders `.cursor` and `.claude`, `>>`/`tee`/`cp` overwrites, and `grep -iE` (NTFS is case-insensitive) | AC3 |
| `.cursor/hooks/block-push-behind-development.sh` `deny()` l.14 | JSON built by interpolation. Escape `\` and `"`, or have node print the deny JSON | AC6 (the 11 Windows failures) |
| `.cursor/hooks.json` | List of 15 ratchets. Unchanged unless a new ratchet is needed (none is planned) | AC7 |
| `.cursor/hooks/tests/*.test.mjs` | Discovered by `scripts/run-ratchets.mjs:34`, which runs on every CI change, so the new tests go here | AC1–AC7 |
| `scripts/tests/holdout-guard.test.mjs` | Existing 15 tests. Its settings test l.95-108 asserts `ratchet.matcher === "Bash"`, which must change to the new set. Runs only in `--factory` CI | AC5, AC7 |
| `docs/agents/error-ratcheting.md` l.23, l.35; `docs/agents/scenarios.md` l.158 | Say "PreToolUse on Bash" and "`Read\|Grep\|Bash`", which the change makes false | docs |

**Steps** (each one red first, then green)
1. **Push-behind JSON fix.** Smallest, and already red on Windows. Escape the message in `deny()`. Add a Linux-runnable test: a payload `cwd` that contains a backslash yields parseable JSON with `permission: "deny"`. It goes first because the Windows baseline must be green before the larger changes are measured.
2. **Normaliser module and its unit tests** (`.cursor/hooks/tests/shell-command.test.mjs`). It is pure, so it can be tested on Linux. Rules:
   - every `\` becomes `/`
   - a command word (at the start, or after `;`, `|`, `&`, `&&`, `||`, `(`, `{`, a newline or the call operator `& `) loses quotes and a leading path, loses `.exe`/`.cmd`/`.bat`/`.com`, and is lowercased; arguments keep their case
   - `$env:NAME`/`${env:NAME}` becomes `$NAME`, and `$env:NAME = "v"` becomes `NAME=v`
   - `Set-Location`/`sl`/`chdir`/`Push-Location`/`pushd` become `cd`
   - `Remove-Item`/`ri`/`del`/`erase`/`rd`/`rmdir` become `rm`, and a Recurse-prefix plus Force-prefix param pair becomes `-rf`
   - `Move-Item`/`mi`/`move`/`Rename-Item`/`ren`/`rni` become `mv`
   - `Copy-Item`/`cpi`/`copy` become `cp`
   - `Clear-Content`/`clc` become `truncate`
   - `Set-Content`/`sc`/`Add-Content`/`ac`/`Out-File`/`New-Item … -Force` become `tee`
   - `Start-Sleep [-Seconds|-s] N` becomes `sleep N`

   The normaliser never deletes text it does not understand.
3. **Ratchet runner.** Add `resolveBash({ platform, env, existsSync, gitExecPath })`. On non-win32 it returns `"bash"`. On win32 it tries these in order: `env.CLAUDE_CODE_GIT_BASH_PATH`; then `<git root>/bin/bash.exe`, where the git root is `git --exec-path` (here `C:/Program Files/Git/ucrt64/libexec/git-core`) up 3; then `env.EXEPATH/bash.exe`. It never accepts a path under `System32` or `WindowsApps`. If none exists, deny with a reason. Then add the second pass: when `normalizeShellCommand(command) !== command`, run every hook again with `tool_input.command` replaced, and deny if either pass denies. Keep the current deny contract (exit 2, reason on stderr). It goes after step 2 because it imports the normaliser.
4. **Per-ratchet PowerShell tests** (`.cursor/hooks/tests/cursor-ratchet-powershell.test.mjs`). They spawn the runner with `tool_name: "PowerShell"`, so the test exercises the whole path. There is at least one denied PowerShell spelling per ratchet in `hooks.json` (15), plus ordinary commands that stay allowed (`Get-ChildItem`, `git status`, `Write-Output hi`, `node scripts/x.mjs`). Ratchets that need env (seed-apify, reset-database, seed-substitute) get `DATABASE_URL` set in the spawn env the way their existing tests do. A ratchet that cannot be tested this way is named in the PR with the reason. Build forbidden strings at runtime (`["git","reset","--"+"hard"].join(" ")`), because the ratchet denies a Bash call whose text contains them, and this plan hit that.
5. **protect-ratchet patterns, with tests** (`.cursor/hooks/tests/protect-ratchet.test.mjs`): rm, mv, truncate, `>`, `>>`, tee and cp of each protected path; the folder forms `.cursor`, `.claude`, `.cursor/`, `.claude\`; mixed case; the PowerShell aliases. Benign cases stay allowed: `cat .cursor/hooks.json`, `rm -rf node_modules`, `cp .claude/settings.json /tmp/x` (source, not target). The target-vs-source rule for `cp` is the hard part (see Risks). Step 5 goes after step 3 so the alias forms arrive through the normaliser.
6. **Holdout guard.**
   - `inHoldout` splits on `/[\\/]/`.
   - `decide` sends `PowerShell` and `Monitor` (when there is a command) to the shell decision, run on both the original and the normalised command.
   - The word scan counts `\` as a path separator.
   - For `PowerShell` and `Monitor`, the CLI exception also treats `(`, `)`, `{`, `}`, `$`, `@`, `,` and the call operator as chaining. Bash keeps today's `CHAINING`, since tightening it there could break the Scenario judge's `--dir "$X"`.
   - New cases are appended at the end of `holdout-guard.test.mjs`. The settings test at l.95 is changed in place. **Do not touch line 1 or the import block** (PR #688 adds `import "./offline-github.mjs";` as line 1 and has a test, "every script test imports the guard first", that fails any `scripts/tests/*.test.mjs` whose first import is something else). So add **no new file under `scripts/tests/`**.
7. **Settings and the settings test.** Change the matchers. The new `.cursor/hooks/tests/claude-settings.test.mjs` asserts that the ratchet and holdout matchers cover exactly the shell tools (plus Read|Grep for holdout), that auto-land matches `Bash` and nothing else, and that `SHELL_TOOLS` from the normaliser module equals the ratchet matcher set. This comes last among the code changes so that adding PowerShell to the matcher does not route PowerShell through a runner that would deny every command (the Linux-subsystem case) while you are working in the session.
8. **Docs.** `error-ratcheting.md` l.23 and l.35, `scenarios.md` l.158.
9. **Evidence for the PR.**
   - Run every `.cursor/hooks/tests/*.test.mjs` and `scripts/tests/holdout-guard.test.mjs` on Windows, one file at a time. Do not run the full `scripts/tests` suite, because of #688.
   - Run them from Git Bash. The existing hook tests spawn `bash` from PATH, so from PowerShell they would hit the Linux subsystem. Say so in the PR rather than change those tests.
   - Then start a fresh Claude Code session on Windows and use its PowerShell tool to print the text of a forbidden git command (`Write-Output "git push --force"`). The denial must show the ratchet's reason. Also confirm that `Get-ChildItem` passes.

**Split**
| Role | Owns | Runs |
| --- | --- | --- |
| implementer (no Role helper) | `.claude/settings.json`, `.claude/hooks/cursor-ratchet.mjs`, `.claude/hooks/holdout-guard.mjs`, new `.claude/hooks/shell-command.mjs`, `.cursor/hooks/protect-ratchet.sh`, `.cursor/hooks/block-push-behind-development.sh`, new `.cursor/hooks/tests/{shell-command,cursor-ratchet-powershell,protect-ratchet,claude-settings}.test.mjs`, `scripts/tests/holdout-guard.test.mjs`, `docs/agents/error-ratcheting.md`, `docs/agents/scenarios.md`, this ticket | `node --test <file>` one file at a time; `node scripts/run-ratchets.mjs` without `--factory` |

**Briefs**
- Implementer.
  - Goal: the 8 criteria, with the smallest change.
  - Read first: `cursor-ratchet.mjs` (all 33 lines); `holdout-guard.mjs` l.33-105; `block-push-behind-development.sh` l.13-17 and l.177; `protect-ratchet.sh` l.29-36; `auto-land-allow.mjs` l.93 (the main-guard pattern); `scripts/run-ratchets.mjs` l.25-46 (test discovery).
  - Red first: the push-behind test "deny JSON stays valid with a backslash path".
  - Never rewrite the 15 ratchets' regexes for PowerShell; the normaliser is the shared fix.
  - Never let the normalised pass replace the original pass.
  - Fail closed whenever Git Bash cannot be found on win32.

**Risks**
- *Claude Code may not run hook commands through Git Bash in a PowerShell-primary session* (the `$CLAUDE_PROJECT_DIR` expansion is bash syntax). Check: in step 9's fresh session, confirm that a PowerShell call reaches the runner at all. A missing hook shows as an allowed forbidden command, not as an error. If it does not run, stop and write it under `## Notes` as `needs-human:`.
- *Hook latency doubles for PowerShell*, which is about 6 s per command today with 15 sequential `spawnSync`, and so will be around 12 s whenever the normaliser changes the text. Check: time one normalised and one unchanged PowerShell command in the step 9 session and put the numbers in the PR. Running the hooks in parallel would cut this, but it is not asked for here; it is a proposal.
- *protect-ratchet false positives*: `cp`/`tee` with a protected path as the source, or `rm -rf .cursor-cache`. Check: the benign cases in step 5 must pass before merging. Match the protected path only as the last argument of `cp`/`mv`, or as the target of `>`/`>>`/`tee`.
- *"A folder that holds them"* also includes the repo root (`rm -rf .`, an absolute root path, `$PWD`). Check: decide in step 5 whether `.`, `./`, `*` and the `git rev-parse --show-toplevel` path are denied. Any form left open is named in the PR, because AC3 allows no silent exception.
- *A normaliser rewrite that turns an ordinary PowerShell command into a deny.* For example, `sc` is also `sc.exe` (the service controller), and mapping it to `tee` only matters next to a protected path. Check: the allowed-commands list in step 4.

**Outside the scope**
- `.gitattributes` (`*.sh text eol=lf`) would make the scripts safe under any bash, but the root is outside `write-scope`. The plan does not need it because the runner forces Git Bash. `/signal-up` if wanted.
- `.claude/skills` and `.claude/agents` are 17-byte text files on this Windows checkout (`core.symlinks=false`). That is spec context for ticket 03, not this ticket.
- `package.json`/CI: no change needed, since `run-ratchets.mjs` discovers `.cursor/hooks/tests/*.test.mjs`. ADR-0060 names no matcher, so no ADR edit is needed.

### Built (2026-12-05)
Where the code differs from the plan:
- The second, rewritten reading by the runners is for PowerShell and Monitor only. Bash is still judged on the text as written, by more patterns in `protect-ratchet.sh`, and the push-behind guard reads backslashes twice for every shell.
- Command words are lowercased and stripped of path and suffix only when a ratchet or an alias names them. Rewriting every command made nearly every command read twice (13 s).
- The runner has no main guard: it fails closed on any error, including a broken import. Tests spawn it.
- The push-behind guard reads a command with backslashes a second time itself.

Measured through the runner on Windows, three runs each: 6.9–7.0 s for a command read once, 13.3–13.5 s for a PowerShell command read twice (a backslash path, `Set-Location`).

Follow-ups filed: `.scratch/triage/issues/2026-12-05-ratchet-hooks-run-in-parallel.md` (proposal), `.scratch/triage/issues/2026-12-05-script-tests-fail-on-windows.md` (signal-up).

### Fix round 1 (2026-12-05)
The first review was red. Fixed, each with a test: the push-behind guard keeps its check of the session directory; the rewrite reads commands behind an assignment or another shell, named `Set-Location`, more switches and `%`; `protect-ratchet.sh` joins line breaks, reads lists, wildcards, braces, pipelines, loops and more ways to overwrite, and no longer reads `||` as a pipe; the holdout guard allows the Scenario CLI written with backslashes. The `protect-ratchet.sh` patterns now run in one `grep`, and anything but "no match" denies.

Measured the same way after the fixes: about 6.2–6.4 s for a command read once, 12.0–12.3 s read twice.

Still open, for Nicklas to accept, since criterion 3 allows no exception: the guards read command text, so the forms listed under `protect-ratchet.sh` in `docs/agents/error-ratcheting.md` pass. A commit message that itself spells a removal of a guard path is denied.

### Fix round 2 (2026-12-05)
The second review was red. Fixed, each with a test: `protect-ratchet.sh` joins lines in `node`, because the bash substitution took more than a minute on a long Markdown table; a parameter with a value after the last path, `./` before a name inside a guard folder, a long option after the target and the `|&` pipe no longer hide a target.

Measured through the runner on a 20,000 character command: 6.4 s read once, 12.0 s read twice, the same as a short one.

Not changed: a few harmless commands that name a guard path next to a removal of something else, such as a loop over files in a guard folder, are denied.

### Fix round 3 (2026-12-05)
The third review was red. Fixed, each with a test: every PowerShell common parameter and `Copy-Item`'s own, down to the shortest prefix, more redirects and long options no longer hide a target; after a `cd` or `pushd` into a guard folder the other ways of writing a file are read too.

A 20,000 character command costs the same as a short one in Bash and in an ordinary PowerShell table (about 7 s and 13 s); the third review measured up to 19 s for some long PowerShell commands.

Each review round found further spellings, and matching command text has no end. Nicklas set a new bar for criterion 3 the same day; a check on the guard files themselves is a later ticket.

### Last review and new-session check (2026-12-05)
The fifth review of `5fc0424c` was red on one text finding: the pull request did not name one kind of harmless denial. The description was corrected and a re-check of that finding was green.

Last criterion, at Nicklas's request run by the session: a new headless Claude Code session (2.1.337, `claude -p`, PowerShell as its only built-in tool) in this worktree on Windows ran `Get-Item .claude\settings.json` and was denied `Remove-Item .claude\settings.json -WhatIf` with the reason `BLOCKED: cannot loosen the factory ratchet via shell.` The file was unchanged. No interactive session was tried.

### Merged (2026-12-05)
Pull request #693 is merged into `development` as `dc10ee69d47d7c9d1bdb0f2bb175c2cc56d0bb48`. Both CI runs on that commit, `merge_group` (47561890036) and `push` (47562271847), concluded success. Checked with `gh`.
