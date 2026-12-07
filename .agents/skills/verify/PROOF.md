# What counts as proof

| Change | Proof |
| --- | --- |
| Logic in `apps/mobile/src/**` | A vitest test that calls the function or hook and asserts the result. Red before, green after. |
| A screen in `apps/mobile/app/**` | Move the decision into `src/` and test it there. A source-text test only for wiring with no other seam, and say so. |
| What a screen shows | The ticket's Device flow under `apps/mobile/.maestro/slices/`, run on the Mac with `apps/mobile/.maestro/device-run.sh`, its screenshots read against the ticket and `docs/design-system.md`. How to write and run it: `docs/agents/device-flows.md`. Not on the Mac: write it, say it has not run. |
| Look and layout rules | `pnpm check:mobile-design-tokens`, `pnpm check:mobile-fixed-height`, `pnpm check:mobile-tab-bar`. |
| A shared token or component | The regression flows the diff reaches: `E2E_FLOWS=regression E2E_FLOW_LIST="$(node scripts/device-flows-plan.mjs --base origin/development)" apps/mobile/.maestro/device-run.sh`. |
| `apps/api` | A vitest test through the HTTP or service interface, against the worktree's own database. |
| A migration | `bash scripts/factory-db.sh migrate` clean on the copy of development, and its `report`. |
| Mail templates | The notify tests, plus a rendered HTML file you opened. |
| A factory script | Its `node --test` file, and the ratchet runner. |

## Where screen evidence is seen

Screenshots and recordings are seen on the pull request, or on the ticket's private issue for App and Admin, compressed and naming the head. Nobody downloads a run artifact to see them, and nothing goes to a public bucket. One command does it: `node scripts/publish-evidence.mjs --ticket <id> --pr <number> --head <sha> --surface app|admin|web <files>` (rules and exit codes: `docs/agents/device-flows.md`, Publishing evidence). It compresses, attaches, reads each attachment back signed in, and posts once per head. It posts on the pull request itself; of what it prints, paste only the line that starts `Safe for the public pull request:`. Every line marked `PRIVATE` names the private issue, its link or a file, and stays out of any public text. The Mac device run calls it itself. A change that could not be screenshotted or filmed is `not verified`, with the reason.

## Traps

- A red test that fails on an import or a missing export proves nothing about the behaviour. Make the assertion fail.
- Running only the new file. The package suite catches the regression next door.
- A red check that was red before the change. Show it red on the base commit before calling it pre-existing.
- A simulator left at a large text size. The size holds for the whole simulator, so later screenshots look blown up. After an AX3 check, reset it in the same step: `xcrun simctl ui <udid> content_size large`. Check with `xcrun simctl ui <udid> content_size` before judging a screenshot.
