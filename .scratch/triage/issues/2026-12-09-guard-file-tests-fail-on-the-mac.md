# Seven guard-file tests fail on the Mac

Status: triage
Kind: signal-up
Origin: pull request from t3/local-ios-simulator-build-fix

## Why out of scope
The pull request changes no hook. The same seven tests fail on `origin/development` (`c83e5bbe`).

## Finding
`node --test .claude/hooks/tests/guard-files.test.mjs` on the Mac (Node 24.10.0) fails seven tests: six about a link to a folder among the guard files, and `caught: sed -i with ${y:+a;b}`.

## Suggested acceptance (optional)
- The file passes on the Mac and on CI.
