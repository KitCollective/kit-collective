# Four threads run on t3-kc before T3 calls it overloaded

Status: triage
Kind: signal-up
Origin: harness-v2/48 (pull request #734; measured on t3-kc, 2026-12-08)

## Why out of scope

Found during an investigation of server load. No ticket was being built. Nicklas's goal: 4 threads in parallel before T3 warns.

## Finding

One thread alone triggers the warning. Observed: one thread running `scripts/tests` plus `break-it.mjs` used 7.74 of 8 vCPU, CPU stall (`avg60`) 85, load 57. Earlier the same day the hook suite alone did the same. No orphan processes and no steal time.

How T3 0.1.14 grades it (read from the installed binary): `severe`, the level that shows the banner, starts when `/proc/pressure/cpu` `some avg60` is at least 60 and CPU idle is under 10 %. The thresholds are constants; no setting and no thread limit were found.

Where the load comes from:

- `ratchets.mjs` starts every hook of `ratchets.json` at once. One `ls` through all the Bash hooks costs about 2.0 CPU seconds (1.6 of them in `ratchets.mjs`), measured on a saturated machine.
- The hook tests add their own fan-out: `{ concurrency: 4 }` and `8` blocks and uncapped `Promise.all`.
- `node --test` runs 7 files at once on 8 vCPU.
- Nothing coordinates heavy runs across threads.

Ordinary commands are not the problem: 4 threads at one command per 10 s each is about 0.8 core (the rate is assumed).

Not measured on 2026-12-08: wall time and CPU time of the hook suite, the effect of any cap, and 4 runs at once. See below for 2026-12-09.

## Done 2026-12-09: option 1

Nicklas approved the CPU cap; it is set on the VM and recorded in the private repository under `infra/t3-host/`. With 4 simultaneous hook suites on `c83e5bbe`:

- T3 stayed at CPU pressure `none`; lowest idle 10.3 % (the warning needs under 10 %).
- Each suite took 1056–1086 s, against 249 s alone.
- 5 load-related failures: `block-push-behind-development` "(j)" (4 s limit) three times, and the `guard-files` unreadable-file test (15 s limit) twice.
- An `ls` through `ratchets.mjs`: 9.5 s median, 51.9 s worst, against the 60 s limit where commands are denied.

What is left is the load itself: options 2 to 6.

## Options (1 is done; the rest are untested)

1. `CPUQuota=650%` on `app-t3code-agents.slice` (a setting on the VM). By T3's formula agent work alone then cannot start the CPU warning; work outside the slice is not capped. Work does not get faster.
2. Run only the touched test files locally, also under `break-it.mjs`; CI already runs the hook tests.
3. One heavy suite at a time on the machine, through a shared lock in `verify.mjs`.
4. `--test-concurrency=2` and lower in-file limits.
5. Run the hook checks in one Node process. Touches guard code.
6. `TURBO_CONCURRENCY=2` and worker limits for the uncapped Vitest packages.

## Suggested acceptance (optional)

- With 4 threads each running its usual verification, T3 on t3-kc does not reach `severe`.
- No hook is denied for passing its 60 s limit during that run.
- Every command denied before is still denied.
