# A check that reads files by line fails on a CRLF checkout

Status: triage
Kind: signal-up
Origin: harness-v2/24

## Why out of scope

harness-v2/24 adds a measuring command. The check and the test below were not touched by it.

## Finding

On a Windows checkout with CRLF line endings, `node scripts/check-factory-ci-tests.mjs` reports `jobs.test` as missing. The same files read with LF endings report nothing missing (compared read-only on 2026-12-05). The test "every script test imports the guard first" in `scripts/tests/offline-github.test.mjs` fails the same way: it lists guarded files as unguarded, and lists none once carriage returns are removed. CI runs on Linux only.

Related: `2026-12-05-script-tests-fail-on-windows.md`.

## Suggested acceptance (optional)

- Both give the same verdict on a CRLF and an LF checkout.
