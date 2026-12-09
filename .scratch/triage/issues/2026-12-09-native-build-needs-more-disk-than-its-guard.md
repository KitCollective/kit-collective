# A full native build needs more disk than its guard asks for

Status: triage
Kind: signal-up
Origin: pull request from t3/local-ios-simulator-build-fix

## Why out of scope
The guard is not part of making the build compile, and the right number needs more than one measurement.

## Finding
`build-local.sh` refuses a full build under 12 GB free (`E2E_NATIVE_MIN_FREE_GB`). On 2026-12-08 a full build on the Mac (16 GB RAM) started with 13 GB free and left 0.6 GB: DerivedData about 8.6 GB, `apps/mobile/ios` 1 GB, the rest swap files and caches. The load average passed 600 during the run.

## Suggested acceptance (optional)
- The guard refuses a build that would leave the disk nearly full, or the build removes its DerivedData when the app is cached.
