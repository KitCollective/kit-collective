# Script tests fail on Windows

Status: triage
Kind: signal-up
Origin: harness-v2/00

## Why it is out of scope

harness-v2/00 covers the hooks and the holdout guard. These failures are in the other factory script tests.

## Finding

Run one file at a time on Windows on 2026-12-05, 22 files under `scripts/tests/` fail, with the same pass and fail counts on `development` and on the ticket branch. One of them, `pr-checks`, does not finish within 240 seconds. CI runs on Linux only.

Fake command-line tools written as a script without a file extension are not executable on Windows, so a call can go past the fake to the real tool. Before PR #688 this dispatched real `Device flows` runs from full test runs on Windows. #688 stops `gh` from reaching GitHub; its own test of the fake wrapper still fails on Windows. Not checked: whether any test can reach another real tool the same way.

## Suggested acceptance (optional)

- The factory script tests pass on Windows, or each file that cannot says why and is skipped there.
- A fake that cannot run fails the test instead of falling through, on Windows too.
