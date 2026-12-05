---
name: build
description: Use when a ready ticket or a review finding needs code. Frame, red test, smallest green, prove, subtract. Not for judging finished work; use review.
---
Kind: Procedure
Starts: model
Reads: the ticket including Notes, its spec, the code and tests at the ticket's seams
You own: a change that is correct, small, inside its write-scope and proven.

## Steps

1. **Frame.** Write two lines in your notes: the goal the ticket's user sees, and the smallest change that meets it. Copy the `write-scope:` globs. Map each acceptance criterion and each What to build clause to one observable behaviour and the seam where a test sees it. Done when every criterion has a seam, or is noted as having none.
2. **Fix round only.** Read the finding's proof first. Name the class of the mistake and grep for every other place it can live. Done when each instance is listed.
3. **Red.** For each behaviour, write the test through the seam's public interface. Cover every field the criterion names and its reverse case. Run that one file. Done when it fails on the assertion, for the reason the ticket describes, and the failing line is in your notes. No production code before this.
4. **Green.** Write the smallest code that turns the tests green. Done when they pass and you added no abstraction, option or layer the ticket does not need.
5. **Prove.** Call the Skill tool with "verify". Done when every line it lists for the touched areas passes, or a red line is shown red on the base too.
6. **Subtract.** Read the whole diff against the base. Delete dead branches, unused exports, narrating comments, guards for impossible states and debug logging. Run step 5 again. Done when green after the cut.
7. **Commit.** One commit per coherent step, saying what changed and why. Push. Done when the branch is on `origin`.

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

- pass: every criterion has a test that went red first and is green now, and `verify` passed.
- fail: a check you caused is still red; name it.
- not verified: a criterion has no seam a test can see; name it and the closest proof.
- blocked: the work needs a file outside `write-scope:` that is not a test or fixture in a package the scope already touches, or any trust-root path. Name the file and why.

## Needs a yes

Nothing beyond the Engineer's stops. A file outside `write-scope:` is checked by `scripts/check-pr-write-scope.mjs` in CI.

## Reply

To the Engineer: per criterion the test as `file :: name` with its red line, the `verify` results, each file outside `write-scope:` with why, the principles that changed a decision, and what could not be proven.

## Hard rules

- Edit an existing test to pass only when the ticket changes that behaviour; say so in the pull request.
- Leave ticket status to the Engineer.

## Tests

Should start: "byg opgave 01", "fix the review findings on PR 712". Should not start: "review PR 712", "skriv opgaverne".
Good run: the red line is in the notes before the first line of production code.
Bad run: a test written after the code, or one that never failed.
