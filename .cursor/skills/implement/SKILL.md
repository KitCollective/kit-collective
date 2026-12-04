---
name: implement
description: Implement one ticket Nicklas named. TDD at spec seams, spawn domain helpers, open a PR into the integration lane with evidence. Use for `ready` tickets and for resuming `in-progress` or `built` ones.
disable-model-invocation: true
---

# Implement

Load `factory.config.json` then `WORKFLOW.md`. Resolve names from [../_shared/factory.md](../_shared/factory.md). The tracker contract is `docs/agents/issue-tracker.md`.

Implement ticket `<effort>/NN`: the ticket file including `## Notes`, the effort's `spec.md` and milestone README.

Use `/tdd` where possible, at the seams already listed in the spec’s Testing Decisions (`/codebase-design` vocabulary). Do not quiz for seams during an unattended run. A hard repro with no loop yet → `/diagnosing-bugs` first, then TDD at the seam.

Run typechecking regularly and single test files during the loop. Before `built`, run the **full** test graph (`pnpm test` or the repo’s equivalent) — a targeted filter is not a substitute. Wait for **all** required GitHub checks on the PR (including image/deploy smokes), not only `test`.

Do **not** run `/code-review` as the pass verdict. Review owns that in a fresh context. You run the mechanical **pre-review gate** below instead.

Do not treat “commit to the current branch” as done. The exit is a PR into the integration lane, evidence on the PR, and the ticket `built`.

## Run

1. **May it start?** Nicklas named it, its `Status` is `ready`, every ticket in `Blocked by` is `merged` (verify with `gh` when the file lags), and no `in-progress` or `built` ticket has an overlapping `write-scope`. Otherwise change nothing and say which check failed. Resume (`in-progress`, `built`, or an answered `needs-decision`) when a branch or PR already exists: same branch, same PR.
2. Every run: read the ticket file and, if a PR exists, its description, comments and review threads (`gh pr view <n> --comments`, and the review comments).
3. On resume, treat `### Review feedback` and other PR comments as the change request. Do not start a new branch. **Fix the class, not the instance** — if feedback names `ci.yml` missing `JWT_SECRET`, grep every workflow that boots the API; if it names one design-system miss, re-read the lock against the whole UI diff.
3a. **Read `### Plan`.** When the ticket's `## Notes` has a `### Plan` (written by the lead, `.cursor/agents/lead.md`), follow it: its steps, its file split and its briefs, one brief per Role you spawn. A plan whose result was `plan-approval` needs the approval before you start. When reality contradicts the plan (a file it assumes is not there, a path outside the write-scope), stop and record it under `## Notes`; the orchestrator spawns the lead again for a replan. When there is no `### Plan`, plan inline: steps, seams, Roles.
4. Branch from `origin/<lanes.integration>` and set `Status: in-progress` on it. One ticket, one PR **into that lane**. Title `<effort>/NN: …`. Copy the ticket's `write-scope:` line verbatim into the PR body (own line, `write-scope: a/**, b/**`); CI's scope ratchet reads the PR text. The description also holds each Acceptance criterion with its proof, the helpers used and the evidence.
5. Out of scope → `/signal-up` (cap `agent.signalUpCapPerRun`). Ratchet files required by `### Review feedback` are in-scope (`docs/agents/write-scope.md`).
6. Evidence goes on the PR. A slice with a screen to show: write its own Device flow, `apps/mobile/.maestro/slices/<effort>-NN.yaml`, from `slices/TEMPLATE.yaml.example` (the path must be inside `write-scope`), and run it on the Mac with `E2E_ISSUE=<effort>-NN apps/mobile/.maestro/device-run.sh` (`docs/agents/device-flows.md`). The run queues on a lock and needs a full Xcode build and about 12 GB of free disk. A red flow is yours to fix. Where this run cannot reach the Mac, say in the PR that the flow has not run and on which commit it is needed. Any other slice: command output, screenshots or recordings in the PR description or a PR comment.
7. After the PR is open **and the pre-review gate passes**: answer addressed review feedback, set `Status: built`. Do not merge and do not enable auto-merge: Nicklas merges.
8. If `### Review feedback` required a ratchet, land it in this PR (`docs/agents/error-ratcheting.md`). Tighten only.

A question or decision only a person can settle: set `Status: needs-decision`, write what is asked, where you stopped and the date under `## Notes`, and ask in the session. Do not guess a product decision. A ticket that turns out to depend on other work: name it in `Blocked by` and say so; a dependency nobody has filed goes through `/signal-up` first.

## Pre-review gate (do not skip)

Do not set `built` until all of these are true. Record the commands and their results in the PR description under `### Validation`.

1. **Locks** — if the slice has UI, read `docs/design-system.md` (tokens, type roles, tab-bar anatomy, component inventory). If it has Nest `/v1` or auth, read `{paths.specs}/Architecture/tech-stack.md` (module boundaries + auth). Flag gaps; do not invent.
2. **Roles** — spawn every matching Role (`/tdd`): Frontend, Backend, DevOps. A slice that touches Nest HTTP and Expo screens whose helper list says `(none)` is a process miss. If the ticket cites `docs/design-system.md` or named lock components (Search, Sheet, Mark, Banner, Tab bar, Empty state), **Frontend** must run — Backend+DevOps alone is not enough.
3. **Lane** — `git fetch origin <lanes.integration>` and rebase before the PR is open, or merge the lane in after, so `gh pr view --json mergeable` is `MERGEABLE`. Behind the lane is not shippable. Never rewrite a pushed branch.
4. **Tests** — full graph, not only the files you touched. Typecheck every package whose src **or tests** you edited (`pnpm --filter <pkg> typecheck`), not only the client.
5. **CI** — wait until **every** required GitHub check is green or skipped-by-design, with `node scripts/wait-for-checks.mjs <pr> --timeout 480` (one blocking command, exit 0 green and MERGEABLE, 1 red, 2 still pending at the timeout, 3 not mergeable, 4 unknown, 5 gh unusable). **Wait in the foreground, in this turn, in slices:** on exit 2 run the same command again, up to 5 times in all (about 40 minutes), then report what is still pending. **Exit 5 is immediate and its verdict line names the real cause (gh too old, auth, missing PR): report that line; do not retry.** Never the watch flag, a sleep or a loop (the ratchet hook denies them), and never ask the human whether CI is green. Image/deploy smokes count. Pending **or red** → stay on the branch; do not set `built`.
6. **Env class** — if you added a required process env (fail-fast at boot), grep `.github/workflows/**` for every job that `docker run`s or otherwise boots that process, and set the var there too.
7. **Mechanical checks** — `pnpm check:review-gate` is clean: no Danish identifier or file name added (`scripts/check-code-english.mjs`), and no living doc names a symbol, prop, flow step or path the diff removed or renamed (`scripts/check-doc-references.mjs`). `node scripts/check-pr-write-scope.mjs`, run from the PR's worktree, is clean. After a rename or removal, grep `docs/`, `CONTEXT.md` and flow comments yourself too: the script only knows what is distinctive.
8. **AC evidence** — every acceptance criterion (and every What to build clause) has a Validation command or Evidence screenshot on the PR. Ticking a box is not evidence. Spec source is the whole ticket body, not AC alone.
9. **Device flows** — a slice with a slice flow has a green run on the current head, with its screenshots on the PR. A new commit that changes what the app or the flow is built from needs a new run. A slice with nothing a screen can show says so in the PR.

## Domain helpers

`/tdd` lists `paths.helpers` and spawns **Role** matches from each file’s YAML `description`. v1 roles: Frontend, Backend, DevOps. Skip planner, lead, checker, release, and files whose description says they are a deprecated alias. Do not hardcode stack names (Expo, Nest, design-system) as agent ids.

When a Role matches, it loads **Area skills** on demand: Expo, Nest, design-system — not as spawned agents. Record Role names and any Area skills in the PR description under `### Domain helpers used`. Product docs win if they conflict with a vendor Expo default.

This implementer still owns the ticket file, the branch, `/signal-up`, the PR and the status line. Role subagents must not do those.
