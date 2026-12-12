---
name: build
description: Use when a ready ticket or a review finding needs code. Frame, red test, smallest green, prove, subtract, open the pull request. Not for judging finished work; use review.
---
Kind: Procedure
Starts: model
Reads: the ticket including Notes and its `### Plan`, its spec, the code and tests at the ticket's seams, `docs/design-system.md` when UI changes, `.scratch/Architecture/tech-stack.md` when Nest `/v1` or auth changes
You own: a change that is correct, small, inside its write-scope and proven.

This run may, without asking again: commit, push, and open or update one pull request into the integration lane. That yes holds for this run only and is never passed to another session. Merging stays with Nicklas.

## Steps

1. **Frame.** Write two lines in your notes: the goal the ticket's user sees, and the smallest change that meets it. Copy the `write-scope:` globs. Map each acceptance criterion and each What to build clause to one observable behaviour and the seam where a test sees it. Follow `### Plan` when the Notes hold one. Done when every criterion has a seam, or is noted as having none.
2. **Fix round only.** Read the finding's proof first. Name the class of the mistake and grep for every other place it can live. Steps 3 to 5 apply to the fix too: the test the finding shows missing goes red before the code changes. Done when each instance is listed.
3. **Red.** For each behaviour, write the test through the seam's public interface. Cover every field the criterion names and its reverse case. Run that one file. Done when it fails on the assertion, for the reason the ticket describes, and the failing line is in your notes. A missing module, import or export is not a red: stub it first. When the behaviour already holds on the base (a guard that already denies), make the test go red against a copy without it, such as the file before the change, and name that copy in your notes. When the ticket moves, renames or copies a path that a guard, list or exception names, the first test is the relative parity test under Moved guarded path below, shown red before the path moves. No production code before this.
4. **Green.** Write the smallest code that turns the tests green. Done when they pass and you added no abstraction, option or layer the ticket does not need.
5. **Break it.** For each new test, break the behaviour it guards with `node scripts/break-it.mjs --run "<test command>" --revert <production file>`, or `--edit <file> --find <condition> --replace <inverted>`. It breaks a copy outside the checkout; never edit source in place or write your own mutation script. Done when each reports `guarded` (exit 0); a `hollow` test (exit 1) is rewritten until it is guarded, and `not verified` (exit 3) is never a pass.
6. **Prove.** Call the Skill tool with "verify". Done when every line it lists for the touched areas passes, or a red line is shown red on the base too. When a screen changes, publish its screenshots and recordings with `node scripts/publish-evidence.mjs` (verify's PROOF.md; paste only its `Safe for the public pull request:` line on the pull request, never a `PRIVATE` line); a change that could not be filmed is reported `not verified` with the reason.
7. **Subtract.** Read the whole diff against the base. Delete dead branches, unused exports, narrating comments, guards for impossible states and debug logging. Run step 6 again. Done when green after the cut.
8. **Commit.** One commit per coherent step, saying what changed and why. Merge the integration lane in when behind; never rewrite a pushed branch. Push. Done when the branch is on `origin`.
9. **Pull request.** Open or update one pull request into the integration lane, titled `ENG-NN: ...` (`WORKFLOW.md`, "Keys"). Copy the ticket's `write-scope:` line verbatim into the PR body, on its own line; CI's scope check reads it. Finish the body before you wait: each edit restarts CI and cancels the run in flight, which then shows as failed; a cancelled run is not red, wait again. Then wait for every required check with `node scripts/wait-for-checks.mjs <pr> --timeout 480`. Wait in the foreground, in this turn: on exit 2 run it again, at most 5 times in all; exit 5 names its cause, report it and do not retry. Never a watch flag (`gh pr checks --watch`, `gh run watch`), `gh event listen`, `watch_pull_request`, a sleep or an `until`/`while` loop. Report to the Engineer only after the wait has ended. Done when exit 0, or the red or pending check is named.

## Moved guarded path

The test holds one list of spellings (plain, redirects, quoted separators, substitution, grouping, PowerShell forms), run for every old and every new place through every runner of the guard. Two assertions: wherever the old place denies, every new place denies; and each spelling is denied by the old place at least once, so no case passes empty. Name the new places in the list before the guard changes; the red line is the places it still allows. Then move. What else moves with the path: exceptions in the write-scope check (`NOT_RATCHETS`), lists, settings and scripts that name it; grep the old path and move each hit or say why it stays. Worked example: `.claude/hooks/tests/protect-ratchet.test.mjs :: where the old place is denied, every new place is denied`. Detail: `docs/agents/parity-test-for-moved-paths.md`.

No fast test can see the behaviour (pure styling, copy, a native-only effect): say why in one line and take the closest proof from `verify`. Never assert on source text when a seam exists.

## Principles

| Read | When |
| --- | --- |
| `principle-test-behavior` | You write, change or keep a test |
| `principle-smallest-change` | You size the change, or want a new abstraction, flag or layer |
| `principle-fix-root-causes` | A bug, a red check or a review finding |
| `principle-model-the-domain` | Logic with state or many branches |
| `principle-prove-it-works` | Before you say a thing is done |

## Done when

- pass: every criterion has a test that went red first and red again when broken, it is green now, `verify` passed and the required checks are green.
- fail: a check you caused is still red; name it.
- not verified: a criterion has no seam a test can see; name it and the closest proof.
- blocked: the work needs a file outside `write-scope:` that is not a test or fixture in a package the scope already touches, or any trust-root path. Name the file and why.

## Needs a yes

Nothing beyond the Engineer's stops. A file outside `write-scope:` is checked by `scripts/check-pr-write-scope.mjs` in CI.

## Reply

To the Engineer: per criterion the test as `file :: name` with its red line and its break, the `verify` results, the required checks, each file outside `write-scope:` with why, the principles that changed a decision, and what could not be proven.

## Hard rules

- Edit an existing test to pass only when the ticket changes that behaviour; say so in the pull request.
- Out-of-scope findings go through `signal-up`, never into this diff.
- A new required env that a process checks at boot is set in every `.github/workflows/**` job that boots that process.
- Leave ticket status to the Engineer.
- Wait for a command in the foreground with a bound (the tool's timeout of at most 10 minutes); one that will not fit runs again in parts. `t3_background_wait` never blocks: it is a marker that keeps the thread `Working` while a background command runs, returns at once, and is only for a command you start and then end the turn on. Start a background command only with the tool's own background start and record its task id, never with `( cmd & )` or another way that loses the id. Before you start a runner again, check the first is gone by its process id (`tasklist /FI "PID eq <pid>"` on Windows, `ps -p <pid>` elsewhere) and by whether its log grew; an empty log is not proof it died. Stop it only by its id (harness-v2/48).

## Tests

Should start: "byg opgave 01", "fix the review findings on PR 712". Should not start: "review PR 712", "skriv opgaverne".
Good run: the red line is in the notes before the first line of production code, and each test went red when its behaviour was broken.
Bad run: a test written after the code, one that never failed, or a pull request opened without its `write-scope:` line.
