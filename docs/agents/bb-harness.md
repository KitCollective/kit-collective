# The bb-harness machine and the AFK developer run

> **Archived (ADR-0079, 2026-12-04).** Linear is not used. This file describes the earlier Linear-driven factory and is kept for reference; do not follow its steps. The current contract is `docs/agents/issue-tracker.md`.

**Retired.** The harness containers are stopped and Optio is removed (ADR-0073). What this page says about Optio no longer runs.

How the isolated machine that runs the AFK developer (`afk-developer`) is set up, and how a run is started. This page is a summary of facts that live elsewhere (`.agents/skills/bb-orchestrate/SKILL.md`, `docs/adr/0058-kit-issue-workflow-and-the-first-run-fixes.md`); when they disagree with this page, they win and this page is stale. Values below were read from inside the container on 2026-10-12 and, for the image and the limits, on 2026-10-17; re-read them with the command beside each before relying on them.

## What the machine is

- A Docker container named `bb-harness` on the Hetzner host, enrolled in bb as machine `host_new78xp362` (`bb machine list`). Identify it by that host id, not by hostname: the container's hostname changes when it is rebuilt.
- The image (`bb-harness:node22`) is built from `node:22-trixie` (Debian 13) with pnpm 9.15.4, a gh that meets the requirement below, git (requirement below), python3 and jq. Its Dockerfile and the script that recreates the container, `run.sh`, live on the Hetzner host in `/opt/bb-harness/`, not in this repo (the root `Dockerfile` is the API image, `seed/coolify/` holds the seed images). `run.sh` recreates both containers; earlier versions sit beside them as `*.prev-<timestamp>`.
- A test Postgres runs beside it as the container `bb-harness-postgres` (`postgres:16`, volume `bb-harness-pg`). It shares the harness's network namespace, so it answers on `localhost:5432` inside the harness and nowhere else; `run.sh` sets the test `*_DATABASE_URL` variables to it.
- The home directory is the volume `bb-harness-home`, so the main clone, the worktrees and the bb enrollment survive a rebuild; the host id stayed `host_new78xp362` through the 2026-10-17 rebuild.
- The main clone is at `/home/node/work/kit-collective`.
- The owner's Mac is the other machine (`host_kttknna49n`). Work that needs a simulator stays there.

### The gh requirement

The harness needs a gh whose `pr checks` subcommand supports `--json`. This is a capability, not a version: `gh pr checks --help` must list `--json`. No minimum version is claimed, because the first release with `--json` was never established.

- Known good: 2.102.0 (the container today).
- Known bad: 2.23.0 (no `--json`).

`scripts/wait-for-checks.mjs` probes this at startup and ends with exit 5 and a verdict line naming the cause when the gh is too old (`scripts/lib/pr-checks.mjs` holds the wording). Do not retry exit 5; replace the gh.

### The git requirement

The harness needs git **2.40 or newer** (`git --version`). The factory scripts are written and tested on the Mac's current git; on 2.39 `scripts/auto-land.mjs` stalled every branch behind the lane (PR #360). Debian bookworm and its backports stop at 2.39, which is why the image is on trixie.

- Known good: 2.47.3 (the container since 2026-10-17).
- Known bad: 2.39.5.

## Limits

| Limit | Observed | Read it with |
| --- | --- | --- |
| Not root | uid 1000, user `node` | `id` |
| Capabilities dropped | `CapPrm`, `CapEff` and `CapBnd` all zero, `NoNewPrivs: 1` | `grep -E "^Cap\|NoNewPrivs" /proc/self/status` |
| Memory cap | 4294967296 bytes (4 GiB) | `cat /sys/fs/cgroup/memory.max` |
| Process cap | 2048 | `cat /sys/fs/cgroup/pids.max` |
| An init as PID 1 | `docker-init` (tini, from `docker run --init`), so orphaned processes are reaped | `cat /proc/1/comm` |
| No `psql` client | the test Postgres is a separate container; there is no `psql` binary in the harness | `which psql` |
| No simulator | Linux, so no iOS Simulator, no Maestro device run | `uname -s` |

What the missing pieces mean in practice:

- **Why the init and the caps.** Until 2026-10-17 the container ran with 512 pids, 2 GiB and bb's `host-daemon` as PID 1, which does not reap orphans. Test runs left `esbuild` and `vitest` zombies behind (275 after two days); they count against the pids cap, and once it was full every new Claude Code process died at start with `Failed to start HTTP Client thread: Resource temporarily unavailable` (KIT-385). If that error comes back, read `pids.current`, `pids.events` and `ps -eo stat | grep -c ^Z` first.
- **No simulator.** A slice's Device flow runs on a GitHub macOS runner instead (`node scripts/request-device-flows.mjs`, ADR-0059), so a mobile slice mostly no longer needs the Mac. The run is asked for before the pre-review gate and goes on while the Reviewer reviews; only the review gate after the Reviewer waits for it (ADR-0059, amendment of 2026-10-18). A red flow there is an Engineer fix round like a red pre-review check. When the hosted run cannot reach a verdict (it ends `error` again after one re-request, or is still missing or pending when the review gate's 40-minute budget runs out), the run ends `blocked needs-human: run device-run.sh on the Mac on <sha>` and the issue goes to `Approval` with no fix round (KIT-343, `docs/agents/error-ratcheting.md`). The local `device-run.sh`, with its before/after comparison, stays on the Mac (`docs/agents/device-flows.md`).

## Secrets

- The names are listed in `bb.env` (names only, safe to commit): `GH_TOKEN`, `LINEAR_API_KEY`, `LINEAR_MAX_CLIENT_ID`, `LINEAR_MAX_CLIENT_SECRET`, `OPERATOR_EMAIL`, `SCENARIOS_GH_TOKEN`. Add a name there only when something reads it.
- The values live in the main checkout's gitignored `.env`, mode 0600. They get there through one command, run from a bb thread on that machine:

  ```bash
  bb secret request GH_TOKEN LINEAR_API_KEY OPERATOR_EMAIL SCENARIOS_GH_TOKEN --write-env /home/node/work/kit-collective/.env
  ```

  It opens a secure form for the person; the values are typed into that form and never pass through the chat, a prompt or a command line. Existing assignments in the file are preserved.
- Posting the `kc/audit` status needs "Commit statuses: Read and write"; the AFK developer run never posts it (the receipt runs only as a dry run), so the person who merges asks for that permission when they need it.
- `GH_TOKEN` is, from stage 4 of `scripts/holdout-flows-wizard.sh` on (KIT-366), a fine-grained token that selects `kit-collective` only: Actions, Commit statuses, Contents, Issues, Pull requests and Workflows read and write, Checks read. It does not reach the Holdout repo, its files or its run artifacts. The scenarios CLI reads and writes the Holdout with its own `SCENARIOS_GH_TOKEN` (Contents and Actions read and write on the Holdout only), which nothing else reads. `.bb-env-setup.sh` logs a logged-out `gh` in from `.env`'s `GH_TOKEN` (else the process env) and otherwise keeps the stored login. On this machine the main checkout's `.env` also holds `GH_LOGIN_FROM_ENV=1`, a setting rather than a secret, so it is not listed in `bb.env`; add the line by hand. With it, when the token `gh` uses differs from `.env`'s `GH_TOKEN`, the hook runs `gh auth login --with-token` from `.env`, which overwrites the stored token without a logout, including one stored with no account name that `gh auth logout` cannot match. The comparison runs inside Python: no value reaches a bash variable, argv or output. A `GH_TOKEN` in the shell's env never replaces a stored login. So after replacing `GH_TOKEN` here, open a new worktree or run `bash .bb-env-setup.sh` from the main checkout; it prints `gh re-logged in from .env`. Set the flag on bb-harness only: the owner's Mac `.env` holds a different `GH_TOKEN` from the owner's own `gh` login, and with the flag every bb worktree hook there would replace that login. `node scripts/scenarios.mjs access` proves the split on this machine (`ambient denied, cli reads`); `bash scripts/holdout-flows-wizard.sh --from 3` walks the setup. Details: "The Holdout token" in `docs/agents/scenarios.md`.
- Max's two Linear app keys reach this machine from the owner's Mac: `bash scripts/sync-harness-env.sh` (from the Mac main checkout) appends the keys that are missing here and prints names only. Max's watchdog (`staff/max/watchdog.js`) checks the three Linear keys every 10 minutes and copies a missing one the same way. On 2026-10-17 this `.env`, written on 16 Oct, lacked them, and Max could not read Linear for 35 minutes. The `.env` lives in the `bb-harness-home` volume, so a rebuild of the container keeps it.
- Nothing on this page, in a prompt or in a thread message carries a value. If a run needs a new secret, add its name to `bb.env` and request it with the command above.

## Updating the clone

The main clone is updated with the existing safe sync, not with a second procedure: `.agents/skills/sync-development/SKILL.md`, or `bash scripts/sync-development.sh` from the main checkout's root. It fetches, fast-forwards the integration lane with `--ff-only` and stops when the branches diverge. Run it in the main checkout (`/home/node/work/kit-collective`), not in a run worktree, before starting a run, so the workflow file and the gate scripts are current.

## Validate and start a run

Both commands run from a bb project thread on the machine (`bb project list` shows the project, `kit-collective`):

```bash
bb workflows validate --file .bb/workflows/afk-developer.js
bb workflows run --file .bb/workflows/afk-developer.js --args '{"issue":"KIT-n"}'
```

The path is the thread's own worktree copy: bb refuses a workflow file outside the thread's workspace ("Workflow scriptPath must stay inside the origin workspace"), so a thread cannot point at the main clone's file. The file is read when the run starts, so it must be current: a thread in a fresh worktree from `origin/development` is; a thread in an existing issue worktree merges `origin/development` into the branch and pushes before it starts the run. From that point on a stale copy stops itself: the run's first step compares the worktree's `scripts/`, `.bb/workflows/` and `factory.config.json` with `origin/development` and stops at `harness` when they differ (merge the lane into the branch and push, then run again). That stop does not count against the run cap. A branch older than that step has no such check, which is why the merge comes first.

`validate` is read-only; run it after every change to the workflow file. `run` returns at once and starts a real run of the issue: do not use it as a test of the command, it would start a second run.

The args are the `meta.inputSchema` of `.bb/workflows/afk-developer.js`:

| Arg | Meaning |
| --- | --- |
| `issue` | Required. The issue key, `KIT-n`. |
| `resume` | `true` to continue an issue that already has a branch and a PR. When the last Engineer result was `ready`, no findings are open on the head and the pre-review gate is open, the run goes straight to the Reviewer (round 0) and spends no Engineer round. A PR that conflicts with development is never reviewed as it is: see `mergeFirst`. |
| `skipLead` | `true` to skip the Lead, for a small issue. |
| `maxRounds` | Total Engineer rounds, 1 to 3, default 2: the first build plus one fix round after a red review. A red review at the cap whose findings the Reviewer marks all `light` (wording of a comment, doc line, name or message; nothing in behaviour, tests, acceptance criteria, the design lock or the write-scope) gets one round more, once per run, logged as `light-extra-round`. That round is reviewed like any other. |
| `machine` | Only written to the run log; it routes nothing. |
| `mergeFirst` | With `resume`, `true` when the PR conflicts with development (Max's tick sets it when its own merge of `origin/development` into the PR branch conflicted; it then aborts and leaves the worktree detached at `origin/development`, so the harness check passes). The first Engineer round opens with the merge: check out the PR branch, `git merge origin/development`, resolve every conflict so both sides' features survive (never one side whole), get the tests green, commit and push, never rebase or force-push; then the round goes on to the pre-review gate and the Reviewer as usual, logged as reason `conflict`. The run does the same without the flag when `resume-point.mjs` reads the PR as `CONFLICTING` (its line starts `CLOSED: conflicting:`), or when a pre-review gate closes on `PR is CONFLICTING` (development moved during the run): the next round is a merge round. Before 2026-10-18 the tick aborted and reported, and KIT-404 (PR #431) and KIT-400 (PR #436) sat in To-do after KIT-403 landed. |
| `autoLand` | `true` to hand a green issue to `scripts/auto-land.mjs` (ADR-0061) instead of stopping at `Approval`. Default false; without it the workflow only asks whether `flow.autoLand.enabled` is on. |

Every return after the run log's `start` line writes one `end` line (`node scripts/run-log.mjs end`: issue, status, stoppedAt, a fixed reason code, and the verdict and round when there are any). Max's tick reads it as "this run has returned" and resumes a run that ended In Progress or In Review on its next tick instead of after `RUN_STUCK_MINUTES` (KIT-298, 2026-10-18). A stop before `start` (harness, session check) writes none.

The receipt dry run reads the verdict only from the Reviewer thread itself (ADR-0056): its last text line `AUDIT-RESULT ...`, or the input of its own final `bb_workflow_result` call in its event log (`bb thread log <id> --json --all`), which must be the thread's last tool call and carry the verdict, the full head sha and the rows; when both are present they must agree. bb stops a worker the moment it calls the result tool, so on 2026-10-19 the Opus Reviewers of KIT-432, KIT-431 and KIT-405 left no final line and every green review stopped at `receipt` until the receipt read the call (ADR-0058, consequence of 2026-10-19). The run never messages a Reviewer thread about its verdict after it returned, since bb has stopped it. When the receipt still finds no verdict, the run logs `no-result-line` and `fresh-reviewer`, spawns one fresh Reviewer on the same head (a delta review since that green head, title `reviewer:KIT-n:r<round>:fresh`), logs its spawn and result, and tries the receipt on the new thread. Only a green review of the same head, served by Optio's proxy, counts; anything else stops at `receipt` In Review with `evidence-gap`. Max's tick resumes such a run (marked `after: "receipt"`, a fresh run with `resume: true`, within `maxStartsPerDay`) instead of retrying only the receipt as a landing: on 2026-10-18 KIT-404's GLM Reviewer answered the ask with JSON, and the receipt-only retry left it In Review for 17 hours (ADR-0058, amendment of 2026-10-19).

**Reviewer route (GLM or Claude).** The move to `In Review` also runs `node scripts/reviewer-route.mjs`, which prints one line: `REVIEWER glm`, or `REVIEWER claude <reason>` when the file `auto-reviewer.claude` is in the main checkout's gitignored `.factory` folder (`override`; delete it to go back), when neither `OPENROUTER_MANAGEMENT_KEY` nor `OPENROUTER_API_KEY` is in the environment or the main checkout's `.env` (`no-key`), when OpenRouter's credits endpoint shows less than `REVIEWER_MIN_CREDIT_USD` (default 1 USD) left (`low-credit`), or when that request fails or is refused (`credits-unreachable`, `credits-key-refused`: the endpoint wants a management key, `credits-unreadable`). On `claude` the Reviewer runs on Opus, or on Sonnet when the Engineer ran on Opus, with no `:openrouter` title and no `reviewer-served` check; Fable is never used. Topping up the account turns GLM back on by itself on the next review. A GLM Reviewer that returns no usable result is checked once more in one runner (`bb optio reviewer-served --title` and the route): when the proxy served it at most 5 calls (`NOT SERVED`, `NOT FOUND`, or `SERVED ... (n calls)` with n up to 5, the 402 of an empty account) or the route now says `claude`, the run logs `reviewer-fallback` and spawns one Claude Reviewer (title `reviewer:KIT-n:r<round>:claude`) on the same head instead of stopping. On 2026-10-19 every GLM Reviewer died on `402 This request requires more credits` and KIT-405, KIT-408 and KIT-431 stopped at `reviewer` (ADR-0067, consequence of 2026-10-19). A run whose Engineer rounds ran on both Sonnet and Opus has no Claude Reviewer the receipt's `--require-different-model` accepts, so it stops at `receipt` with `evidence-gap`.

The Reviewer reads CI instead of repeating it: the required checks on the head (`gh pr checks`) are its evidence for tests, typecheck, lint and builds, and it runs at most one targeted test file, output trimmed, to probe a gap it suspects. On KIT-298 (2026-10-18) the fifth Reviewer re-ran the api-contract, api and mobile suites (1,837 tests) that CI had already run green on that head. Before each review the workflow runs `node scripts/review-mode.mjs KIT-n [--green <sha>]` with the move to `In Review`. It answers `REVIEW-MODE delta <sha>` only when the workpad's Review matrix is complete, has no `finding` and was read at that one green head (the run's own last green head, when it has one, must be the same), and HEAD is that head plus merges of `origin/development` alone: no commit of the branch's own, and no merge that took one side of a file both sides changed whole. The Reviewer then reads only `git diff <sha>..HEAD` inside the write-scope, each merge's resolution and the files both sides changed, re-reads `mergeable` and `required-checks`, and carries the other rows forward with the new `at` and evidence `unchanged since <sha>`. Any other answer is the full review of the merge-base diff, as before. Git decides the mode, never the model.

The Reviewer never writes Linear. In permission mode `auto` the classifier refused its `node scripts/linear.mjs comment-update` as an External System Write although `.claude/settings.json` allows it (KIT-298 on 2026-10-18, KIT-404 on 2026-10-19), so clean reviews came back amber and a person pasted the matrix. The Reviewer now writes `### Review matrix` (and on red `### Review feedback`) to the gitignored `review-matrix-<KIT-n>.md` in the worktree's gitignored `.factory` folder in the run's worktree and validates it with `node scripts/review-matrix.mjs validate`. The move to `In Review` removes an earlier round's file. After the Reviewer returns, the review gate's first runner runs `node scripts/linear.mjs review-matrix KIT-n --head <sha>` right before `gate.mjs review`: it refuses a missing file (`matrix-missing`), a matrix that does not validate, a row whose `at` is not the head, or a checkout at another head (`matrix-invalid`), and otherwise replaces those workpad sections with the file's lines as the Reviewer wrote them (ADR-0058: the workflow moves the text, it judges nothing). A refused or failed publish is logged with its reason code (`matrix-write-failed` for a Linear error). After a green review the Reviewer is asked once to write the file, then the publish and the gate run again; a green review whose matrix still did not reach the workpad holds `In Review` as amber, with no fix round and no receipt. A red review goes to its fix round as before.

By default the run goes from the session check to `Approval` and stops there (ADR-0058). `Approval` is not merge permission: a person moves the issue to `Merging` and starts the land step. That human path is unchanged.

With auto-land on (the `autoLand` arg, or `flow.autoLand.enabled` in `factory.config.json`) the normal path ends at `Done` and `Approval` is the exception exit. After the dry-run receipt the workflow runs `node scripts/auto-land.mjs start <pr> --issue KIT-n --handoff`, which itself re-checks the PR, the issue, the risk class, the independent reviewer, the `kc/audit` receipt (it posts it, through `audit-receipt.mjs`), the review gate, the runaway ceiling and the circuit breaker, takes the merge lock, trial-merges the lane (a clean merge goes through; a conflict is refused), sets `Merging` and enqueues; then `auto-land.mjs finish` waits for the merge and the integration check and sets `Done`. A refusal, an ejected PR or a red integration check moves the issue to `Approval` with `ready-for-human` and a comment naming the cause. The workflow itself never posts a receipt, sets `Merging` or merges; only `auto-land.mjs` does, from inside its own checks (ADR-0061). It is shipped off.

**Switching auto-land on and off.** Any one stops it: the label `hold` on the issue; `touch .factory/auto-land.off` in the main checkout (delete the file to allow it again; it wins over everything); `flow.autoLand.enabled` false in `factory.config.json` and no `autoLand` arg. To turn it on for every run set `flow.autoLand.enabled` to true in the main checkout's `factory.config.json` (a PR cannot do it for itself: the script reads the main checkout's copy). `flow.autoLand.maxPerDay` (default 100) is only a runaway ceiling. The real brake is the circuit breaker: after `flow.autoLand.breakerAfter` (default 3) consecutive failed finishes `start` refuses with `breaker-open` until a person fixes the cause and runs `node scripts/auto-land.mjs reset`. Merges are serialised through the merge lock; a second `start` waits for it. `node scripts/auto-land.mjs start <pr> --issue KIT-n --dry-run` runs every check and changes nothing.

**Auto-land in auto permission mode.** The runner threads and Max's thread run Claude Code in permission mode `auto`, whose classifier refused `auto-land.mjs start ... --force-enabled` as a safety bypass (2026-10-17: KIT-384, KIT-319 and KIT-372 all stopped with `runner-no-result` and the command had never run). The PreToolUse hook `.claude/hooks/auto-land-allow.mjs` approves exactly one shape, `node scripts/auto-land.mjs start|finish <pr> --issue KIT-n` with auto-land's own flags (optionally in the runner's `( ... ); echo "KIT-EXIT:$?"` wrapper), and gives no opinion on anything else. A runner whose shell still refuses a command reports `DENIED`, and the stop note names the refusal. Max's stuck-at-auto-land routine (`staff/max/tick.js`) resumes a run whose last event is `runner-no-result` on the next tick; otherwise it waits `LANDING_STUCK_MINUTES` (30) after the run's last event.

An issue gets at most `flow.maxRunsPerDay` runs (factory.config.json, 8; raised from 3 to 5 on 2026-10-18 after infrastructure stops used up the starts of KIT-290, and to 8 on 2026-10-19 in PR #481) in 24 hours, resumes included: the session check refuses the next one and names the cap. Raising it is a committed change by a person, never something a run does for itself.

**Infrastructure failures have their own ceiling.** A run that stops on the machinery before it produced any work (no Lead plan, no Engineer result and no review verdict in that run) writes its `end` line with reason `infra-failure` and a fixed `cause`: `runner-no-result` (a command runner returned nothing and the run stopped on it) or `reviewer-fallback-failed` (a GLM Reviewer with no result that the proxy served at most a handful of calls, or whose route turned Claude, and then a Claude fallback with no result either). The workflow decides this in code, never a model. The session check counts such starts against `flow.maxInfraRunsPerDay` (10) instead of `flow.maxRunsPerDay`, and Max's tick lists an issue in `resumeLoops` at either ceiling by the same rule (`startCounts` in `scripts/lib/gates.mjs`, copied into `staff/max/tick.js`; a test holds them equal). A start whose run wrote no `end` line counts against `flow.maxRunsPerDay`, as before. On 2026-10-19 OpenRouter ran out of credit, every GLM Reviewer died on its first call with a 402, and KIT-405, KIT-408, KIT-431 and KIT-432 each used five starts in about 90 minutes without a review. A Reviewer that worked (many proxied calls) and gave no result, and any stop after an Engineer round, still count as ordinary starts.

## Start Milestone scenarios

The second workflow on this machine, `.bb/workflows/milestone-scenarios.js` (ADR-0060), judges one finished milestone's Holdout Scenarios on the hosted iOS Simulator and sets the `Scenarios` commit status on the `development → staging` promotion PR. What it does, its subcommands and its errors: `docs/agents/scenarios.md`. Validate and start it the same way, from a bb project thread in a fresh worktree of `origin/development` (its harness check stops a stale copy as the AFK developer's does):

```bash
bb workflows validate --file .bb/workflows/milestone-scenarios.js
bb workflows run --file .bb/workflows/milestone-scenarios.js --args '{"project":"<Linear project>","milestone":"<Linear milestone>","pr":<promotion PR>}'
```

| Arg | Meaning |
| --- | --- |
| `project` | Required. The Linear project name, as in Linear (`Holdout Scenarios`). |
| `milestone` | Required. The Linear milestone name (`Fixture`). Both names may hold letters (accented ones too), digits, spaces and `. , : ( ) + _ / -`, start with a letter or digit, and are at most 80 characters; anything else (a quote, `$`, a backtick, a backslash, `!`) is refused, because the names sit in double quotes in a command. |
| `pr` | Required. The number of the open `development → staging` PR. |
| `machine` | Only written to the run log; it routes nothing. |

`run` starts a real run: it posts a commit status that everyone sees on the `development` tip and spends macOS minutes (runsPerScenario hosted runs per Scenario, at ten times the Linux rate), so it is a person's decision. The run refuses, posting nothing, unless every issue of the milestone is `Done` or `Canceled`, the PR is an open `development → staging` PR and the milestone has a Holdout file. It needs, on top of the AFK developer's: a `GH_TOKEN` that may dispatch workflows (`actions: write`) and write commit statuses (`statuses: write`) in `kit-collective`; `SCENARIOS_GH_TOKEN`, which reads the Holdout and dispatches its producer workflow (the flow artifact is made in the Holdout repo, KIT-366); the `kit-collective` Actions secret `SCENARIO_FLOWS_TOKEN`, with which the hosted runs download it; and `ffmpeg` on the machine for the judge to see the recording (without it the judge judges from the screenshots). It can wait about 4 hours for the hosted runs.

### Promotion path

`Scenarios` is not a required check on `staging` since 2026-11-29 (ADR-0060, note): ruleset `lane-staging` requires `test` and has no bypass actors. The path for one milestone, in full in `docs/agents/automations.md` section 4:

1. Every issue of the milestone is `Done` or `Canceled`.
2. The `development → staging` promotion PR is open (a person opens or updates it today; the hourly opener is not wired).
3. Optionally, a person starts Milestone scenarios (above) with the project, the milestone and the PR.
4. The Scenario judge posts `Scenarios` on the PR head. Red: the failed Scenarios go back through the issue flow (KIT-354), then a new run on the new head. Any push to `development` moves the head and needs a new run.
5. When `test` is green, a person merges. Never an agent, never auto-merge.

A milestone with no Holdout file gets no `Scenarios` (the run refuses). Neither that nor a red `Scenarios` blocks the merge.

## What the workflow cannot do

- **No per-agent machine.** bb gives a workflow worker no machine, worktree or visibility option; every worker (Lead, Engineer, Reviewer, runners) runs in the environment of the thread that started the run. A run started on the container runs entirely there, so a slice that needs the Mac or Postgres cannot be split. The routing table in `.agents/skills/bb-orchestrate/SKILL.md` applies to hand-driven runs only.
- **Gate results are not merge-grade.** The exit codes and verdict lines of `scripts/gate.mjs` reach the workflow through a runner model that relays them. A relayed result is as reliable as that model. That is why nothing is merged on a relayed result: either a person re-runs `node scripts/gate.mjs review <pr> --issue KIT-n` and the audit receipt themselves, or `scripts/auto-land.mjs` re-reads everything itself right before it enqueues (ADR-0061). The Optio plugin's `optio_gate` tool (KIT-363) runs `scripts/gate.mjs` on the calling thread's machine and records its own exit code, verdict line and commit SHA (`bb optio gates`), so a result from it is not a relay; AFK developer starts using it in KIT-364, and until then this bullet holds.
- **It never merges.** It writes only `In Progress`, `In Review`, `Approval` and `Blocked`, runs no merge lock and no land step, and runs the receipt only as a dry run. With `autoLand` on, `scripts/auto-land.mjs` does the merge steps; the workflow still names no merge command and no merge state.

The reasoning, and the other limits (self-reported thread ids, the model pairing, what was never verified against real threads), are in `docs/adr/0058-kit-issue-workflow-and-the-first-run-fixes.md`; who writes the run log is `docs/adr/0052-the-run-log-is-central-and-written-by-the-orchestrator-only.md`.
