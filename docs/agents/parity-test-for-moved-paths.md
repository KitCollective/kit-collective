# Parity test for a moved path

Read by the Engineer (`build` step 3) and the Reviewer (`review` step 4) when a ticket moves, renames or copies something that a guard, list or exception names by path: a hook, a deny rule, a write-scope exception, a check script's file list, a setting.

## Why

harness-v2/04 moved the ratchet hooks. Review rounds 1 and 2 failed on the same class: the rules tied to the old path did not move with it, and a test that ran the same text through the old and the new runner never compared "delete the old copy" with "delete the new copy". The relative test written in round 2 found the class in one run. Written first, it finds it before round 1.

## The test

The first test of the ticket, written before the move and shown red.

1. **One list of spellings** of the denied act, with `T` standing for the place: plain (`rm -f T`), redirects (`rm -f 2>&1 T`, `&>/dev/null`), quoted separators (`'R&D.txt'`, `"a;b.txt"`), substitution (`$(...)`, backticks, `<(...)`), grouping and expansions (`${x:-a;b}`, `{ a; b }`), and the PowerShell forms (`Remove-Item`, `Move-Item`, `-Path 'a;b.txt',`). Add one spelling for each way the guard reads a command differently.
2. **Run it for every old place and every new place**, through every runner the guard has (Bash and PowerShell), with each place spelled the way that runner takes it (`/` or `\`). Copies count as new places.
3. **Relative assertion.** For each spelling and runner: when the old place denies, every new place denies. Fail with the list of new places that were allowed, so the red line names them.
4. **Not empty.** A second test: each spelling is denied by the old place at least once. Without it a spelling the old place never denied passes step 3 by returning early, and a new spelling no guard knows passes unseen.

Red first: the new places are written into the list before the guard changes, so step 3 fails on the places the guard does not yet cover. Show that line. Then move the path and its rules until the test is green. A parity test that was never red proves nothing about the move.

## What else moves with a path

grep the old path across the repository, and for each hit move it, or write down why it stays:

- exceptions in the write-scope check (`scripts/lib/pr-write-scope.mjs`, `NOT_RATCHETS`, the Ratchet exception in [write-scope.md](write-scope.md));
- lists and registries that name the path (`.claude/hooks/ratchets.json`, check scripts' file lists);
- settings that name it (`.claude/settings.json` hook commands and permissions);
- scripts and workflows that call or read it (`scripts/`, `.github/workflows/`, package.json scripts);
- docs and skills that cite it.

A move drops the old name where the old place is gone; a copy keeps both names.

## Worked example

`.claude/hooks/tests/protect-ratchet.test.mjs`, from harness-v2/04:

- `SPELLINGS` is the one list; `SHELLS` holds Bash and PowerShell with each shell's path form and reading of the command.
- `where the old place is denied, every new place is denied` runs each spelling for each shell against `OLD_PLACE`, returns early when the old place allows it, and asserts that the list of new places that allow it is empty.
- `every spelling is one the old place denies` asserts that each spelling is denied by the old place in at least one shell.

## Review

The Reviewer checks the test exists and was red before the change: the head's history or the Engineer's red line shows it. A moved guarded path without it is a finding, blocking under the unmet-criterion row of `BAR.md`: the ticket's own acceptance criteria cannot be met by a move no test compared.
