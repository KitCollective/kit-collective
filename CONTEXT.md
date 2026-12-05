# KitCollective

Nordic football-shirt collector product. Use these terms in specs, tickets, commits, and Linear titles.

<!-- factory:generated-start -->
## Orchestration

Generated from `factory.config.json`. Do not put product nouns here.

**Control plane**:
Linear. Status + `ready-for-agent` + blockers decide what runs. Implement and factory-checker enqueue only with `ready-for-agent`.
_Avoid_: GitHub Issues as source of truth, Linear Assignee → Agents → Cursor as dispatch

**Runtime**:
Desktop `/issue-session`, started by the approver for named issues. No dispatch worker runs; the PI worker was archived on 2026-09-01 (`docs/agents/pi-harness-archived.md`).
_Avoid_: assuming a planner claims `ready-for-agent` issues by itself, Cursor Cloud Agents as dispatch

**Product MCP**:
Coolify MCP and `kc_seed_mcp` are Desktop or Cloud Agent wiring.
_Avoid_: treating Coolify or Seed MCP as factory dispatch

**Kickoff**:
`/to-spec` for a new Linear project + milestones. No issues yet.
_Avoid_: creating tickets during spec

**Feature spec**:
`/to-spec` against an existing project.
_Avoid_: a second Linear project for the same effort

**Vertical slice**:
One issue that cuts schema → API → UI → tests and is demoable alone.
_Avoid_: horizontal tickets (schema-only, API-only)

**Dispatch**:
`To-do` + label `ready-for-agent` + unblocked (+ Agent field empty). `Backlog` is not dispatchable. Human remains assignee. Linear Agent stays empty (Cursor in that menu starts a Cloud Agent). Planner claim order = Linear priority (`dispatch.priorityOrder`).
_Avoid_: assigning Cursor as Agent or Assignee, treating priority as eligibility, dispatching from `Backlog`

**Status chain**:
The Linear statuses an issue moves through, named in `factory.config.json` `states` and resolved by name. `Triage` (inbox, Linear built-in) → `Backlog` (unshaped or deferred by the owner, not ready) → `To-do` (dispatch status) → `In Progress` (claimed, coding) → `In Review` (pre-review gate passed) → `Approval` (waiting for a human) → `Merging` (merge approved; PR enqueued) → `Post-Merge` (PR merged, integration lane being verified) → `Done`. `Blocked` (started work waiting for another issue) and `Approval` can be entered from any working stage. `Canceled` and `Duplicate` sit outside the chain. There is no `Parked`: a deferred issue is `Backlog`. A merge fail returns the issue to `In Progress`. Board order left to right: Triage, Backlog, To-do, Blocked, In Progress, In Review, Approval, Merging, Post-Merge, Done, Canceled, Duplicate. ADR-0057.
_Avoid_: the old names `Implementing`, `Ready for merge` and `Parked`; inventing extra statuses

**To-do**:
The dispatch status (`dispatch.state`): shaped, approved and ready to be picked up. `/to-tickets` publishes here because its quiz step is the human's approval. A To-do issue with an unresolved `blockedBy` is simply not dispatchable. The only unstarted status. Only for issues that have never started: a started issue never returns here.
_Avoid_: using it for unshaped or deferred work (that is `Backlog`)

**In Progress**:
The issue is claimed and being coded, including after a review or merge failure. Renamed from Implementing.
_Avoid_: Implementing

**Approval**:
Waiting for a human, at any stage (renamed from Ready for merge, and now cross-stage). Three shapes: `needs-info` (the agent asks a question), `ready-for-human` (the agent needs a yes/no decision or permission, including a lead `plan-approval`), or neither (review is green and the approver may merge). What is asked and the stage it came from go under workpad `### Waiting`. The human answers in a Linear comment, or moves the issue to `Merging` to approve the merge. An answer **resumes the issue in its Issue thread** ahead of any new start; it never sends a started issue back to `To-do` (2026-10-18: answers through `To-do` made 17 started issues wait behind new work and start over in new threads). While it waits, the issue keeps its **Reserved write-scope**. `Approval` is never merge permission by itself; only the move to `Merging` is. With auto-land enabled the normal path does not stop here: `Approval` is the exception exit, used when a rule was exceeded or a person is genuinely needed (ADR-0061).
_Avoid_: Ready for merge; reading an issue in `Approval` as merge permission; answering by moving the card to `To-do` or to a specific stage; `Approval` for what Max or the Lead can settle (a wider write-scope in the same area, a missing result line, a receipt, another review round)

**Blocked**:
Work that has started needs another issue done first. Requires at least one unresolved `blockedBy`; if a person is needed it is `Approval`, not `Blocked`. An agent that finds the dependency files it with `signal-up` (it lands in Triage, the owner accepts it) and then `node scripts/linear.mjs block <KIT-n> --by <KIT-m>`. At queue-build time the orchestrator moves a Blocked issue whose blockers are all Done or Canceled to `To-do`. Resumes only when its blockers are Done.
_Avoid_: Blocked for a question or a decision (that is `Approval`); Blocked without a `blockedBy`

**Waiting** *(workpad section `### Waiting`)*:
What an `Approval` issue is waiting for: what is asked, the stage it came from, `Asked: <date>`. When the orchestrator claims the issue again it swaps `needs-info` / `ready-for-human` back to `ready-for-agent` (one atomic `label swap`, the Triage group is single-select), writes `Resumed: <date>` under it, and resumes from the workpad with `--resume`.
_Avoid_: asking the question only in a comment; leaving the label on after the answer

**Reserved write-scope**:
The `write-scope:` of a started issue that is not running (waiting in `Approval` or `Blocked`, or between runs) still counts against every new start: nothing overlapping starts until it is done. The issue gives up its live-run slot, never its paths.
_Avoid_: freeing an issue's paths while it waits for an answer

**Resume order**:
When a slot is free, the dispatcher takes work in this order: a landing that stopped, then an issue whose `Approval` was answered, then a stalled run, and only then a new start from `To-do`.
_Avoid_: starting new work while an answered or nearly done issue waits

**Merging**:
The approver moved the issue here from `Approval`, or `scripts/auto-land.mjs` set it after re-checking every condition itself (ADR-0061): this is merge permission (the PRs are opened with the approver's own GitHub account, so GitHub's approving review cannot be used). The PR is enqueued and stays `Merging` until GitHub says `MERGED`.
_Avoid_: using a GitHub review approval as merge permission; setting `Merging` from the workflow, a thread or an automation instead of a person or auto-land

**Auto-land**:
`scripts/auto-land.mjs` (ADR-0061): the only thing besides a person that sets `Merging`. `start` re-reads the PR, the issue, the risk class, the independent reviewer, the audit receipt, the review gate, the runaway ceiling and the circuit breaker itself and refuses with one verdict line if any fails; `finish` waits for the merge, sets `Post-Merge` once the PR is `MERGED`, then sets `Done` only after the land gate (`node scripts/gate.mjs land`) is open, or raises the alarm (`Approval` + `ready-for-human`). Off by default (`flow.autoLand.enabled`, the `autoLand` workflow input, the `hold` label, the file `auto-land.off` in the gitignored `.factory` folder of the main checkout). `Approval` stays the exception exit.
_Avoid_: reading a green relayed gate result as enough; auto-land for a high-risk or oversize change, or a `surface:mobile` change with no slice flow (ADR-0064); calling it Auto-merge (the archived worker rule below)

**Post-Merge**:
The PR is merged. Set by the factory once the PR is `MERGED` (`scripts/auto-land.mjs finish` or `/land`); Linear's GitHub integration moves no issue on a merge. The integration lane is verified green here, then the worktree is reaped. `Done` is set only after `node scripts/gate.mjs land <pr> --issue KIT-n` exits 0; a gate that is not open leaves the issue in `Post-Merge`. `blockedBy` does not resolve here.
_Avoid_: pointing Linear's GitHub automation at `Done`; calling a merged but unverified issue Done

**Workpad**:
The single workpad comment on an issue. `### Review feedback` is why a pass was sent back. Edited in place — never a second `## Agent Workpad`.
_Avoid_: a new comment thread per agent turn

**Role comment**:
One new top-level Linear issue comment per factory role transition (planner claim, implement → In Review, checker pass/fail, Auto-merge flip/refuse, land success/fail). Separate from the workpad.
_Avoid_: a new comment per tool call; duplicating findings that belong in `### Review feedback`

**Description AC**:
Checker pass ticks `[x]` on Acceptance criteria in the issue **description** and writes one verdict comment per criterion. Rewrites a stale line and comments why — never silently ticks unmet text.
_Avoid_: implement ticking description AC before checker pass; checker pass without updating description when criteria are met

**Signal-up**:
Out-of-scope bug or debt, filed as a new Linear **Triage** issue. Never coded in the current PR.
_Avoid_: expanding the PR, applying `ready-for-agent` to the finding, filing into `Backlog`

**Proposal**:
Out-of-scope feature or optimisation. Same ingress as signal-up (Triage), different label.
_Avoid_: mixing with `signal-up` on the same issue, filing into `Backlog`

**Land**:
Merge to `development` after Auto-merge or Nicklas moves the issue to Merging. The merged PR is Post-Merge; Done only after `gate.mjs land` is open. Land writes one role comment with the merge SHA (or merge error on return to In Progress).
_Avoid_: landing to staging or production from an issue run

**Auto-merge**:
Worker moving Approval → Merging when the PR is MERGEABLE, required checks are green, and loop counters under workpad `### Loop counters` are under the cap. Pi delegate is not a gate. On refuse, writes one workpad note and one role comment; Nicklas can still move Merging.
_Avoid_: force-push; treating Auto-merge as land; requiring Pi delegate for flip

**Promotion**:
A Linear **milestone** complete → `staging`; release helper → `production`. Separate from land. Not the whole project at once. The `development → staging` PR merges only with a green `test`, and only by a person.
_Avoid_: deploy, release PR as a synonym for land, treating the Linear project as one staging dump

**Triage** *(Linear state)*:
Inbox for Sentry, signal-up, and proposal. Planner never claims.
_Avoid_: the Triage *label group*, `needs-triage`, filing leftovers into `Backlog`

**Duplicate** *(Linear state)*:
This work already exists on another issue. No agent action.
_Avoid_: deleting the issue instead of marking duplicate

**Write scope**:
Path globs on an implementation issue the implementer may change.
_Avoid_: treating surface labels as write scope
<!-- factory:generated-end -->

**Lead**:
The read-only agent that plans one issue before the implementer builds (`.cursor/agents/lead.md`, ADR-0051). Writes `### Plan` in the workpad. Not the planner. Inside a run it also settles what the Engineer cannot: when the Engineer stops `blocked`, the run asks the Lead again (a **replan**), and only a **Human call** goes on to `Approval`.
_Avoid_: calling the lead "planner" (the planner claims and dispatches), a lead that writes code, stopping a run for a question the Lead can settle

**Human call**:
What only Nicklas decides, and so the only reason a run stops in `Approval`: changing an acceptance criterion or a product decision; a conflict with, or a gap in, the design lock; factory files and rules; schema, auth and billing; a merge auto-land may not do; a signal-up that changes priority. Max settles operations (a wider write-scope in the same area, a missing result line or receipt, another review round, a resume after a crash, a flaky test run once more and signalled up). The Lead settles the work inside the ticket (the plan, splitting it, choosing an approach the criteria allow, a neighbouring module the code needs).
_Avoid_: `Approval` for anything Max or the Lead can settle

**Review finding**:
One item a Reviewer gives on a red review: the file and line, what is wrong, and what green looks like so it can be checked, marked `gating` or `nit`. Only `gating` findings keep the review red. The Engineer's fix round answers each finding (fixed in a commit, or disagreed with a reason). From the third round the Lead replans instead of another patch. At most five rounds.
_Avoid_: a finding without a way to check it; a nit that keeps a review red; a sixth round

**Run log**:
The central JSON-lines record of the issue flow, written only by the orchestrating session (ADR-0052). Fixed fields and reason codes, no free text.
_Avoid_: a log per worktree or machine, free-text reasons

## Language

**Kit**:
Catalog truth for a shirt design (club / season / type). Not a user’s copy.
_Avoid_: shirt as catalog, jersey for the catalog row

**UserJersey**:
A collector’s owned instance of a Kit, with photos and personal fields. Points at a Club **or** a NationalTeam (siblings — exactly one), plus season. Not a Club row with `kind: national`.
_Avoid_: Kit (for a copy), collection item; stuffing a national side into `clubId`

**Condition** (Stand):
How worn a UserJersey is, as the Collector judges it: a whole number 1–10, where 1 is worn out and 10 is as new. Required at Save, never pre-selected and never set by Vision. Shown as "8" with "Stand af 10", or "stand 8" in a line of text. Stored values from before 2026-11-30 became new 10, used 7, worn 4.
_Avoid_: new / used / worn as stored values; star ratings; grade; half points

**Signed** (Signeret):
An optional mark the Collector sets on a UserJersey, false until set. It is the Collector's own claim: nothing verifies it and Vision never sets it. A signed UserJersey shows its first `signature` close-up large on its page.
_Avoid_: verified signature, authenticity (a separate field); Vision detecting a signature

**Story** (Historie):
The Collector's own words about a UserJersey, stored in its `notes`, at most 1000 characters. Shown to the owner only.
_Avoid_: a second story field; description (that is a photo's Beskrivelse); showing it to another Collector

**UserJerseyPhoto**:
One photo on a UserJersey. Four universal roles (`front` | `back` | `left` | `right` — Forside /
Bagside / Venstre / Højre) plus many `other` (Andet) with an optional free Beskrivelse, and three
detail roles for close-ups: `signature` (Signatur), `neck_label` (Nakkemærke) and `badge` (Badge),
any number of each, added on the jersey page and not offered by capture. At most ten
photos per UserJersey. Mærke is not a role.
_Avoid_: a third fixed `label` role; a closed Andet enum; more than ten photos on one copy; Vision
assigning roles

**CatalogLabel**:
Locale + kind name for master data. The English seed string is not the Danish UI name.
_Avoid_: hardcoding English as the UI label

**Vision suggestion**:
Gemini Flash-Lite output (model per ADR-0077) (OpenRouter via `OPENROUTER_VISION_API_KEY`, pinned to Google, or direct `GEMINI_API_KEY`). Identity prompt uses Huddle kit-type / badge / omit discipline, per-field confidence, clubHintAlts, and season-from-this-shirt graphic/sponsor (not a remembered older kit). When a front photo is present, seasonHint is dated from the front; the back print fills player only and must not change season. Detail crops stay in the infer so a surname the back slot cropped away can still map the player. Nest is the catalog judge: manufacturer+sponsor Kit-hit first; CatalogLabel label+alias and compact sponsor/manufacturer spellings (same diacritic fold on retrieve as on score); unique type/colours among N hits lock without a second Vision call; missing sponsor still locks a unique manufacturer kit on that Club or NationalTeam. Club UUID is only a Club row; NationalTeam kits set `suggestions.nationalTeamId` (never a NationalTeam UUID in `clubId`) and still lock season/type/catalogKitId. Unique kit hit locks season/type/catalogKitId. Missing Kit rows do not omit a visual seasonHint — map it onto TeamSeason for that side at model confidence (never kit-lock 95 from a year-string match). A squad row for the named player/number may reject an impossible year; two remaining squad seasons omit season rather than keep the wrong hint. A mapped playerId with sufficient confidence constrains club (and season) candidates to that player's `player_club_season` career; a conflicting clubHint is not preselected (remap to the best career club or catalogMiss-style). Many remaining kit hits omit catalogKitId and may take one second look with catalog facts (still Google-pin, max two Vision calls). Grouping maps photoIds into UserJersey drafts (max ten photos per copy), incrementally as unbound photos land, with prior groups kept intact. Identity jobs for bound rings queue sequentially 1→2→3 as soon as the first grouped jersey has photos (Vision worker concurrency 8). A detail crop stays in the infer so the back print can map a player. When that player's career rejects the hinted year and more than one squad season remains, one second look picks the season from those labels using the front. Persist catalog UUIDs after confirm. Grouping is judged per group, not per job (the job's own confidence is its surest group): a group at or above the pre-select bar (70) binds automatically via the existing bind reducers, then fill-order on that draft so empty universal slots receive bound photos in picker order; a group from the suggest bar (50) up to the pre-select bar becomes a draft marked "Tjek" (photos bound, sorted first on the bulk overview); a group below the suggest bar leaves its photos without a jersey. A group lands on the draft that already holds one of its photos, so a group left loose never shifts the others. Vision never lets the VLM invent Photo roles; the collector still owns Erstat / Skift rolle.
_Avoid_: raw model names as foreign keys; auto-committing Photo roles; sending collector photos to non-Google OpenRouter providers; using the factory `OPENROUTER_API_KEY` for Vision; inventing sleeve patches or treating crest years as pads; Eve or pgvector on the collector Vision path; dumping the catalog into the VLM

**Vision label**:
Save-time snapshot on an identity Vision Matcher job: suggested versus selected Club xor NationalTeam, season, type, catalogKitId, player, and patch. The supervised example. Later UserJersey edits are not this snapshot. May point at UserJerseyPhoto keys in lane R2; bytes stay there.
_Avoid_: scoring the live UserJersey row as the label; grouping bind as a label this increment; exporting photos to a vendor training bucket; sending the pair to Google so Gemini retrains

**Vision eval**:
Nest scores the Vision label at Save — per-field hit, `user_action`, and class (`accepted` | `alias` | `coverage` | `model` | `transport`). Staff Admin lists rows. A factory eval-agent aggregates and drafts Vision improve proposals. Not a collector surface. Not a second Gemini call per Save.
_Avoid_: live Gemini as the score; mixing grouping quality into identity scores; CI fake adapters as this eval; valuation as the noun

**Vision improve**:
Staff-gated proposal rows in Postgres, shown in the Admin Data table: CatalogLabel alias, identity prompt, or seed backlog. Staff applies. Not an auto-write of Club, Kit, or season. Vertex fine-tune of Gemini is a later increment.
_Avoid_: auto-committing master data from collector Saves; CLIP / pgvector / Eve on this path; OpenRouter as the learner; Hugging Face as this increment; a new Confirm chrome; a /to-design for this table if the master data Data table is reused

**Save**:
Must not wait on Vision, kit completeness, or manufacturer. Required side is Club **or** NationalTeam (xor) plus season, type, size, condition, ≥1 photo.
_Avoid_: blocking save on inference; requiring `clubId` when the copy is a national shirt

**Lane**:
One of `development`, `staging`, `production` — git branch, GitHub Environment, and EAS channel. Same names, different objects.
_Avoid_: environment as a synonym without saying which object

**Device flow**:
A Maestro flow that drives the iOS Simulator build and takes a named screenshot at every meaningful step, plus one recording. Each mobile slice has its own, `apps/mobile/.maestro/slices/<KEY>.yaml`, with one step per Acceptance criterion a screen can show. Ten **regression flows** (first session, Add jersey and three of its identity-block states, Collection, Search and bid, the Club page under Search, Inbox, Wishlist and paywall) sit under `regression/` and run on request. They run on the approver's Mac against a local API, one run at a time in a queue, and a red Device flow blocks a PR through the `Device flows` commit status.
_Avoid_: e2e test as a synonym for an API integration test; worker browser screenshots as evidence for a mobile slice; a flow that needs a manual step

**Test Collector**:
The Collector eight of the ten regression flows, and a slice flow by default, sign in as (the first-session flow starts signed out and stops at the code screen with its e-mail), with a Comp Entitlement and fixed Vision. A second test Collector owns the open-for-bids UserJersey and signs in for the Wishlist and paywall flow. Both have fixed ids and are reset before every flow; the reset writes only rows they own, and removes other Collectors' rows only where those point at a test Collector (a favourite, a conversation, a report or a block).
_Avoid_: a real Collector's account in a flow; a lane-wide Vision switch; a fourth lane for tests

**Evidence run**:
The screenshots and recordings of one run of a Device flow (a slice flow, or the regression flows) for one commit, in the evidence bucket (its own public bucket, never a lane bucket) under `e2e/<sha>/`, kept 30 days. "Before" for a PR is the latest passed `development` Evidence run of the same flow at or before the PR's merge base; a slice flow has none, so its steps are `new`. "After" is the PR head.
_Avoid_: committing screenshots to git; comparing against `staging` or an arbitrary older run; evidence in a lane bucket

**Design finding**:
What the review reports for a step whose screenshot differs from "before": the change was not asked for by the issue, or it breaks a named rule in `docs/design-system.md`. Advisory: it goes into `### Review feedback`, it does not fail the `Device flows` status, and the reviewer never edits UI.
_Avoid_: failing a PR on a model's opinion; a suggestion without the "opinion" label; a design-lock break with no rule cited

**Scenario**:
One end-to-end story of what a Collector does and gets, in plain language, belonging to one milestone. Drafted by `/to-spec`, approved by a human, and run by the Scenario judge against `development` before that milestone promotes to staging.
_Avoid_: test, user story, e2e; calling a slice's Device flow a Scenario (a Device flow is one issue's evidence, written by its implementer)

**Holdout**:
The set of Scenarios, kept outside this repo, that implementing and reviewing agents must not read. Its separation is provenance, not unforgeability: on a shared machine an agent could reach it, so the guard is a hook plus a record of who read it.
_Avoid_: hidden tests; Scenarios in this repo; claiming the Holdout cannot be read

**Satisfaction**:
The fraction of Scenario runs the Scenario judge scores as giving the Collector what the Scenario promises, for one milestone on one `development` SHA. Reported on the promotion PR, never the gate: the milestone promotes only when every Scenario is met (ADR-0060).
_Avoid_: pass rate, green, coverage; confusing it with a Vision eval (which scores Vision labels at Save)

**Scenario judge**:
The factory role that turns the Holdout's Scenarios into runs, executes them, and scores Satisfaction. Never implements, never reviews a PR, and the only role that reads the Holdout.
_Avoid_: validator (ADR-0053 uses it for ref checks), Reviewer (judges one PR's diff), tester

**AFK developer**:
The bb workflow that takes one issue from `To-do` to `Approval` (Lead, Engineer, gates, Reviewer). It sees the titles of its milestone's Scenarios, never their text.
_Avoid_: kit-issue (its former name, ADR-0058); calling it the planner or a dispatch worker

**Milestone scenarios**:
The bb workflow in which the Scenario judge runs one milestone's Holdout against `development` and sets the `Scenarios` status on the promotion PR (ADR-0060).
_Avoid_: milestone promotion (Promotion is the PR itself); running it per issue

**Optio**:
_Retired (ADR-0073)_: Optio, and with it **Board**, **Staff**, **Charter**, **Heartbeat**, **Staff chat**, **Optio Inbox** and **Operating setting** below, no longer runs. The terms stay because earlier ADRs use them.
The software factory built on bb: the bb plugin that runs KitCollective's Loops from Linear (the Board, the Loop registry, the record of runs, its pages in bb) and its Staff. Its code names no product; KitCollective's names live in `factory.config.json`.
_Avoid_: Factory (its working name until 2026-10-15); meta-agents (its former plugin); the stand-alone Optio Factory and Optio Run (retired, replaced by this); the PI worker (archived); harness (the machine the runs use)

**Loop**:
One registered kind of unattended work: a trigger (a Linear condition or a schedule), the bb workflow it runs, the roles in it, and the hand-over it ends in. AFK developer and Milestone scenarios are Loops.
_Avoid_: workflow as a synonym (a workflow is the file a Loop runs); session (a person is present); automation (bb's scheduling primitive)

**Board**:
Optio's dispatcher: every tick it reads Linear, finds what triggers a Loop, and starts runs within each machine's capacity and without write-scope overlap. The only dispatcher.
_Avoid_: planner (the archived claim agent); kit-dispatch or a dispatcher thread; a second dispatcher beside it

**Staff**:
Optio's standing agents: each has a first name and a job title ("Max, Engineering Manager"), a Charter, a Heartbeat and a budget, and owns one area of repetitive work. Staff pull only levers a person could pull and never start a run; the Board does. Today: Max (Engineering Manager), Chris (DevOps Engineer), Sophie (Reliability Engineer), Brad (Data Analyst).
_Avoid_: calling Loop roles (Lead, Engineer, Reviewer, Scenario judge) Staff, since they are spawned for one run; agent names with æ, ø or å, or two with the same first letter; bot, worker

**Charter**:
The file that defines one Staff member: name and title, who they are, what they own, their Heartbeat, budget and tools, and what they must never do. Hiring or changing a Staff member is a reviewed change to their Charter.
_Avoid_: a Staff member defined only in a plugin's database or a chat; system prompt as a synonym (the prompt is one part of the Charter)

**Heartbeat**:
When a Staff member wakes on their own: a schedule or a trigger, after which they do their routine, record what they did, and stop.
_Avoid_: polling in a loop; automation as a synonym (a bb automation is how a Heartbeat is scheduled)

**Issue thread**:
The one bb thread an issue lives in from plan to land: every run and resume of that issue happens in it, and the Lead, Engineer and Reviewer of each run are its child threads.
_Avoid_: issue session (a session means a person is present, see **Loop**); a new thread per resume; a thread per phase

**Staff chat**:
The one standing bb thread between Nicklas and a Staff member, where they talk and where the Staff member's status and questions arrive; its memory comes from the Staff member's own memory, not from one long context. The Staff member's routine work is their activity log, not the chat.
_Avoid_: a thread per task or per wake with a Staff member; mixing the activity log into the chat

**Optio Inbox**:
Optio's page of everything waiting on Nicklas: issues in `Approval`, a run's `### Waiting` question, his Linear mentions, watchdog alarms and Staff questions, each answered where it shows. It reads from Linear and writes back to it; Linear stays the source of truth and works beside it.
_Avoid_: notifications (bb's and Linear's own); a second approval state outside Linear; approving by anything but setting `Merging`

**Operating setting**:
A switch or limit of a Loop or Staff member that a person changes from Optio without a code review (on or off, a cap, a schedule, a model, a budget), recorded with who and when, and overriding `factory.config.json`. What a Loop or Staff member is and may do (its trigger, workflow, roles, tools and limits of trust) stays in the repo and changes by a reviewed PR.
_Avoid_: editing a Charter or the Loop registry from the UI; an unlogged override

**Football Data Seed**:
The Linear project for vendor ingest: Transfermarkt hierarchy, then Football Kit Archive hierarchy, then Join workflow, then Cross MCP. Successor to KitCollective Seed. Still the one seed board beside the KitCollective product project.
_Avoid_: a third Linear project; filing fetch tickets on the product board; keeping KitCollective Seed alive beside this one

**Hierarchy grain**:
One addressable unit of the football tree: League, League season, Club, Club season, NationalTeam, NationalTeam season, Player, or Player season. Each grain is fetch → normalize (our fields + ExternalId) → map, with a Seed reference. Club and NationalTeam are siblings — not a kind on one row. The first public interface of Football Data Seed — not the one-sentence walk.
_Avoid_: one nested dump as the first accept; calling a grain a Seed run; stuffing a national side into Club; exposing Fetch steps as the chat protocol

**NationalTeam**:
Catalog side for a country team (Denmark, Sweden). Own table, UUID + CatalogLabel + ExternalId. Not a Club. Kits hang off `nationalTeamId`.
_Avoid_: a Club row with `kind: national` as the product model; treating Club search as the only name for a national side

**Hierarchy proof**:
The first live accept of Transfermarkt Hierarchy grains in the development lane: Superliga 2010/11 for every Club grain that season, and Denmark men at World Cup 2010 for NationalTeam grains. Women’s national sides use the same loop — not the first accept. Not a fifth milestone.
_Avoid_: treating the full 1995/96–2025/26 range as the first accept; treating Superliga as the only team kind; requiring a women’s side before the men’s World Cup 2010 proof

**Seed reference**:
Documented seed-module interface for a Hierarchy grain (inputs, output fields, ExternalId, forbidden fields). Not a Nest `/v1` seed endpoint.
_Avoid_: product `/v1` seed; scrapers on the Nest request path; treating Catalog peek as the reference

**Join workflow**:
The composed walk that fills a named competition season (Club sides or NationalTeam sides, then FK kits on those sides) and proves master data plus image bytes in the lane. Third Football Data Seed milestone. Operator entry: `seed-apify join` (structured scope or one-sentence `join sentence`). Not MCP.
_Avoid_: treating the walk as the first accept; fusing TM and FK into one MCP tool before the walk is proven; a club-only walk as the product ceiling

**Compose catalog**:
The written accept for Join workflow research (KIT-145): what a **complete named season** means in lane Postgres and R2 for the Club path and the NationalTeam path, how Hierarchy grains compose in order, and how Catalog peek proves the walk — before KIT-146 codes the module. Lives in `.scratch/football-data-seed/compose-catalog.md`.
_Avoid_: coding the Join walk without this catalog; treating the one-sentence Seed run as milestone 1 accept; mixing Club and NationalTeam into one compose checklist row

**Complete named season**:
For a proof scope (Superliga 2010/11 or Denmark men World Cup 2010), master data rows from every required Hierarchy grain **and** admin_only image bytes for every kept Kit (and kader portraits when present) in the lane Postgres + R2 bucket. Defined in the Compose catalog — not “league season page fetched” alone.
_Avoid_: calling `club_proof` without squads “complete”; counting training-kit FK rows toward proof; public archive URLs on peek

**Seed MCP**:
The Football Data Seed MCP server. Own URL (`SEED_MCP_URL`, path `/mcp`) on a unique hostname — Coolify auto-FQDN (sslip.io) until a named DNS exists; never Coolify’s MCP URL. In-tree Streamable HTTP adapter is `@kit/seed-mcp` (`seed/mcp`, `start:http`); Coolify assigns the hostname (KIT-148). Coolify hosts a **24/7 application** (`seed-mcp`, `seed/coolify/docker-compose.mcp.yml` / `wire-mcp.sh`); one-shot Apify/FK compose files stay jobs. Ingest chat talks only to this URL. Long jobs run in that service. Tools are `seed_grain` and `seed_join`.
_Avoid_: Coolify `control` for ingest; sharing the Coolify MCP URL; calling Coolify MCP the seed interface; treating `kc_seed_mcp` stdio as the Cross MCP accept; a laptop-only stdio server as the accept; hardcoding a production domain in git; treating Seed MCP as a one-shot Coolify job

**Seed MCP token**:
Bearer token (`SEED_MCP_TOKEN`) required on every Seed MCP HTTP request. Fail closed if missing. Coolify app env holds the server copy; Desktop and Cloud Agent use the same **name** for the client header. The value is never in git. Not an OAuth authorization server in v1.
_Avoid_: anonymous public MCP; putting the token in the repo or in client bundles; treating Coolify’s API token as this token; an OAuth AS as the v1 gate

**Seed MCP catalog**:
The written accept for Cross MCP research (KIT-147): hostname uniqueness vs Coolify MCP, token env name, and tool shapes — before KIT-148 hosts the server. Lives in `.scratch/football-data-seed/mcp-catalog.md`.
_Avoid_: coding Streamable HTTP without this catalog; treating stdio `GetMcpTools` as Cross MCP done

**seed_grain**:
Cross MCP tool for one Hierarchy grain (the `seed-apify grain` kinds). Not a Fetch step. Not the Join walk.
_Avoid_: exposing Fetch steps as MCP tools; calling `seed_apify` the Cross MCP grain tool

**seed_join**:
Cross MCP tool for the Join workflow (`club`, `national-team`, or `sentence`). FK after facts runs inside this tool.
_Avoid_: a sibling `seed_fk` chat tool; fusing TM and FK into one tool instead of Join

**Cross MCP**:
The last Football Data Seed milestone: `seed_grain` and `seed_join` on Seed MCP HTTP (`kc_seed_mcp`). Not the first accept.
_Avoid_: MCP as milestone 1; routing ingest through Coolify MCP; treating predecessor `seed_apify` + `seed_fk` as the accept

**Vendor research**:
The first Football Data Seed issue, and the opening slice of later milestones. Maps what Transfermarkt and Football Kit Archive can yield, what we keep as master data, and what UI or backend flows can use. Blocks every other issue on this project until the field catalog is accepted.
_Avoid_: implementing grains before the field catalog; researching by scraping every league; treating ADR-0002 as name-and-number only

**Rich grain**:
When a Hierarchy grain is fetched, take every usable fact for that entity so a later UI or backend flow does not need a second vendor hop. Club facts, **Honours** (Club, NationalTeam, Player), kader body facts (position, DOB, nationality, height, foot), player identity depth (including place of birth, home-country name, Player photo, jersey number history), kit sponsor and Kit colours are **master data now** once Vendor research named them. Still drop market value, agent PII, and vendor branding logos. Human-only ingest is the reason depth is not deferred. Postgres for kader / player body: `player.date_of_birth`, `height_cm`, `preferred_foot`, `primary_country_id`, `place_of_birth`; `player_club_season.position` — see schema-gap.
_Avoid_: a thin id+name+number fetch as the ceiling; a second Seed run just to backfill facts that were on the page the first time; storing market value or agent PII because they were on the page; labelling Club facts, Honours, Kit colours, or Player photo as “later” after the catalog keeps them

**Club facts**:
Transfermarkt club profile / `datenfakten` depth kept as master data now on the Club grain: official name, founded date, stadium, capacity, club colour swatches, website. Not kit colours. Not contact address or phone. Human-only Rich grain — take them while on the page. Postgres: `club.founded_on`, `stadium_name`, `stadium_capacity`, `primary_color_hex`, `secondary_color_hex`, `website_url` — see schema-gap.
_Avoid_: treating club colour swatches as Kit colours; storing Tel/Fax/address as master data; deferring Club facts to a second Transfermarkt hop

**Player registration**:
Parent club vs loan (club kader) or call-up club (NationalTeam kader). Call-up club on NT `plus/1` is master data now; loan markers stay open until season-true HTML is confirmed. Not agent PII.
_Avoid_: trusting Joined / Signed-from columns that show present-day dates on historical kader pages; inventing loan flags when the HTML has none

**Honours**:
Titles and trophies from Transfermarkt `/erfolge/…` for **Club** and **NationalTeam** (`/erfolge/verein/{id}`) and **Player** (`/erfolge/spieler/{id}`). Master data now on those grains (Rich grain) — season + title text as listed, plus the trophy or competition mark when the titles table rendered an image (bytes in the lane object store, `catalog_mark` on the honour row). Same noun across side and player. Postgres: **`honour`** table — see `.scratch/football-data-seed/schema-gap.md`.
_Avoid_: scraping market-value charts as honours; inventing titles not on the page; treating “Teilnehmer” participation rows as wins without keeping the vendor wording; blocking a Club season squad map only because the club Honours page failed when identity facts already landed; persisting the Transfermarkt image URL on the honour row

**Catalog mark**:
Club crest, league badge, honour trophy, and national-team mark bytes from the Transfermarkt image CDN. Master data now: stored like Player photo (`rights: unresolved`). Club, national-team and league marks are `visibility: public`: signed-in Collectors see them in the app (ADR-0068, ADR-0069). Honour trophies are `admin_only`. Postgres: **`catalog_mark`**. Object keys are ours (`club/{tmId}/crest`, `league/{code}/badge`, `honour/erfolge/{id}`) — never `tmLogoUrl`. Admin Master Data and club Honours may render them; Astro and OG do not until rights are cleared.
_Avoid_: treating the crest as ADR-0002 “TM branding” drop of a hot-linked URL; inventing SVG crests; using `KitPhoto` as a club mark; serving an `admin_only` mark to a Collector

**NationalTeam season**:
Catalog row that a **NationalTeam** fielded a squad in a **Season** — sibling of `TeamSeason` (club path). Master data now for Denmark WC 2010 proof. Postgres: **`national_team_season`** + **`player_national_team_season`** — not a Club row.
_Avoid_: stuffing NT squad into `player_club_season`; skipping NT season because `team_season` exists for clubs only

**Player photo**:
Archive portrait of a Player from Transfermarkt (kader or profile). Master data now on the Player grain: bytes in the lane object store, `rights: unresolved`, operator-only visibility until cleared — same rights pattern as KitPhoto. Postgres: **`player_photo`** table — see schema-gap.
_Avoid_: treating the face image as ADR-0002 “TM branding” drop; serving unresolved player bytes on collector surfaces; fetching player images through Football Kit Archive or Decodo-on-FKA

**Jersey number history**:
Transfermarkt `/rueckennummern/spieler/{id}` — season + club or NationalTeam + jersey `#` over a career. Master data now on the Player grain (Rich grain). Cross-checks kader `#` and supports collector contests (“who wore 10 that season”). Postgres: **`player_jersey_number`** table — see schema-gap.
_Avoid_: treating current profile shirt number as history; inventing rows Transfermarkt did not list; blocking Club season map only because history fetch failed when kader `#` is already present

**Kit colours**:
Primary and secondary colour name + hex from Football Kit Archive / FKApi. Master data now on the Kit grain (extend normalize + schema with the grain). Not Transfermarkt club colour swatches. Postgres: `kit.primary_color_hex`, `kit.secondary_color_hex` — see schema-gap. Focused catalog: `.scratch/football-data-seed/fk-field-catalog.md`.
_Avoid_: deferring colours because the fixture type is still thin; treating manufacturer brand logos as colours; fetching FKA through Decodo to “unlock” colours

**Kit sponsor**:
Shirt sponsor name from Football Kit Archive when the source exposes it. Master data now on the Kit grain. Postgres: **`kit.sponsor_name` already exists** — no new column. Club match kits often have it (FCK 2010-11 Carlsberg). NationalTeam World Cup match kits often do not (Denmark 2010). FKApi REST does not return sponsor today (**transport gap**) — do not drop the fact; populate when FKApi adds the field or a non-Decodo FKA parse lands. Training-shirt sponsors (Denmark 2010 Arla) drop with those types.
_Avoid_: inventing a new sponsor column; dropping sponsor because FKApi lacks it; treating a training-kit sponsor as the match-kit sponsor; routing FKA through Decodo to scrape sponsor

**Kit type (FK)**:
Our `kit.type` enum is closed: `home`, `away`, `third`, `fourth`, `gk`, `special`. `kit.variant` is an open slug from the Football Kit Archive URL remainder (`european`, `supercoppa-italiana`, `v2`, `clasico`) and **null** on the league default of that type. Identity is `(side, season, type, variant)` with null-safe variant. Cup, anniversary, Clásico, Super Cup, and Champions League / European match kits stay **own rows with own photos** — never dumped onto league Home. Admin club Jerseys lists the type-default (and GK slots / occasion-only specials that have no type-default). Occasion kits of the same type nest as a **Variants** section on that default’s kit drill, with a link to the variant kit. `kit.competition` slash-lists become per-token links when the token matches a league CatalogLabel (NFKD, alphanumeric); unmatched tokens stay plain text. Do not invent a Super Coppa league from FKA copy. Training, anthem, track, rain, pre-match, pre-season, travel, bench, warm-up still drop. Stem wins over HTML Type when two kits share Type but differ in URL (`uefa-super-cup` vs `uefa-super-cup-1`). Multiple `gk` rows per side+season are allowed (`gk` + `home` / `away` / `fourth` / `1`). Coolify listing ingest is Wayback-only (prefix CDX ∪ archived `{slug}-{season}-kits/` hrefs). Decodo stays off FKA.
_Avoid_: storing Track/Training as `special`; merging two homes that differ only by variant; inventing a cup enum; listing Super Cup Home as a peer jersey when league Home exists; inventing types not in `@kit/domain`; changing collector Confirm chips in this slice; treating a missing Wayback snapshot as a parser bug

**Tournament squad**:
A competition-specific NationalTeam roster (e.g. World Cup 2010 final 23) as distinct from the calendar-year NationalTeam kader on Transfermarkt. Hierarchy proof still uses the NT season grain; the WC-only cut stays open until a clean vendor page is confirmed.
_Avoid_: treating every calendar-2010 Denmark kader row as a WC starter; inventing FIWC participants from empty HTML

**Mapping**:
What one source value means in master data: an FKA competition or manufacturer, by its FKA id or, without one, its name, mapped to a competition or a manufacturer, or marked dropped when it means nothing (a training kit's competition, say). Stored in `external_ref`; a dropped mapping has no internal id (migration 0075). Staff reads them under Ingest → Mappings in Admin: Unmapped (an open ingest issue still waits on the value), Mapped and Dropped, the value carried by most source pages first (ticket 39, built 2026-12-04). Staff maps a value, or drops it, from that list: the issues waiting on it are resolved and their archived pages parsed again with no credits, all in one transaction with the mapping and its audit record; a manufacturer value also becomes an alias of the manufacturer (ticket 40, built 2026-12-04). The ingest reads a mapping by FKA id first, then by `name:` key, and raises no issue for a dropped value.
_Avoid_: a list of dropped values apart from the mappings; mapping a value to a thing of another kind

**Human-only ingest**:
Football Data Seed issues stay `ready-for-human` only. Not `ready-for-agent`. Planner does not claim. Humans implement so hierarchy, join, and writes are done carefully.
_Avoid_: `ready-for-agent` on this project's slices; PI dispatch on Football Data Seed; treating this label here as a missing-info wait

**Seed run**:
One sentence that starts the full ingest for a Seed scope into a lane’s Postgres. Composes Hierarchy grains. Lives in the Join workflow milestone. Desktop operator path is `/seed-run` over the `seed-apify` CLI (grains and `join`). Cross MCP wraps the same CLI later. Internally the job walks Fetch steps and writes rows. Nest never fetches Transfermarkt.
_Avoid_: Nest HTTP seed; “sync all of football”; making the human @ club then season then squad; treating the Seed run as the first Football Data Seed accept; calling Coolify `control` or Seed MCP to ingest when the CLI is available

**Competition query**:
The operator names a league in natural language (`Premier League`, `La Liga i Spanien`, `tyrkiske Superliga`). The Seed job resolves that to a Transfermarkt competition (id + slug + country): catalog alias first, otherwise a Transfermarkt search. Country words disambiguate. Then the existing walk: Competition season page → clubs → kader → numbers.
_Avoid_: a closed hardcoded world list as the only way to name a league; treating every Superliga as Denmark

**Seed scope**:
What one Seed sentence covers: a club + one season (squad and numbers), or a named competition + Season range (every club that season, squads and numbers). Superliga is the Proof run; Bundesliga and others are the same loop.
_Avoid_: Superliga-only as the product ceiling; treating a club-season ask as a different product

**Fetch step**:
Internal hop inside a Hierarchy grain or Join workflow: resolve club, resolve season, fetch that club-season’s squad, or (only if needed) fetch a player profile. Not the documented grain. Not one nested dump of a club plus the whole roster in a product API.
_Avoid_: calling a Fetch step the Hierarchy grain; exposing Fetch steps as the MCP chat protocol before Join workflow; product `/v1` seed endpoints

**Player profile fetch**:
An extra Transfermarkt hop for one player. Used only when the squad list row is missing identity or jersey number.
_Avoid_: a profile call for every player when the squad list already has id, name, and number

**Proof run**:
The first live accept of a Transfermarkt path: one Superliga season, every club that season, squad and jersey numbers, into the development lane. Same loop as a full Season range — smaller scope so MCP and Postgres are proven before a multi-hour job. Kader fetch’s first live accept is the same grain, through the Seed proxy on Coolify — not Opt-in Apify.
_Avoid_: treating the proof as the product ceiling; requiring the full 1995/96–2025/26 range before any row is accepted; treating an Apify proof as proof that CX33 can GET Transfermarkt without a proxy

**Already seeded**:
A club + season is already seeded when that pair has a squad with jersey numbers in our Postgres. The next Seed run skips fetching that pair from Transfermarkt.
_Avoid_: skipping every later season because the club exists; still paying Apify and only skipping the database insert

**Competition season page**:
The Transfermarkt page for that league season. The club list for a Seed run comes from there, so promotion and relegation are included.
_Avoid_: a hardcoded Superliga club roster

**ExternalId**:
The vendor’s stable id (Transfermarkt, Football Kit Archive) on our row. Our UUID is the primary key. Same vendor id on a later run finds the same club/player/kit instead of inserting a duplicate.
_Avoid_: using Transfermarkt’s integer as our primary key

**Season range**:
Inclusive seasons of the named competition from a start label to an end label (e.g. Superliga 1995/96–2025/26, Bundesliga 05/06–19/20). The job expands that to every season of that competition in between.
_Avoid_: treating a range as a single season; treating `0001` as calendar year 1991 without saying so; assuming every range is Superliga

**Kader fetch**:
The live Transfermarkt path: HTTP GET of the Competition season page and each club’s kader HTML (`plus/1`), then Cheerio parse of squad and jersey numbers into the existing mapper. Same Seed run / Seed scope as before. Not an Apify Actor run. Not felipeall as a hosted API.
_Avoid_: calling this a Nest scraper; treating Cheerio as anti-bot; fetching a player profile page when the kader row already has id and number

**Seed proxy**:
Outbound HTTP(S) proxy used **only for Transfermarkt**. Policy module: `resolveTransfermarktTransport` (ADR-0042, ADR-0043). Setting `SEED_PROXY_URL` makes Decodo Site Unblocker (`unblock.decodo.com`) the transport everywhere, **Desktop included** — the machine IP could not hold a bulk run and the AWS WAF only yields to the Unblocker's rendered pass. `SEED_TM_TRANSPORT=direct` is the opt-out; Coolify / server (`SEED_REQUIRE_PROXY`) still fail-closes without a URL. Portrait bytes stay on the direct connection to the image CDN. Football Kit Archive / listing HTTP must **not** use Decodo (ADR-0041).
_Avoid_: pointing Decodo at Football Kit Archive; treating a Desktop `.env` `SEED_PROXY_URL` as mandatory for local TM; Coolify Traefik as the TM unblock; Decodo Web Scraping API (`POST /v2/scrape`); datacenter proxies; public free-proxy lists; a naked GET from CX33 “just to try”

**Opt-in Apify**:
The existing Store-actor FetchAdapter. The operator must explicitly choose it. It is not an automatic fallback when Kader fetch fails or is slow. Quota is spent only when Nicklas opts in.
_Avoid_: retrying HTML 202s on Apify by default; treating Apify as the primary Coolify path

**FK after facts**:
Kit ingest for the same Seed scope, only after that scope already has Club or NationalTeam plus Season rows from Transfermarkt. Writes Kit identity (including Kit colours, Kit sponsor when the source has it, normalized Kit type, design, competition, release date, and the FKA description) and admin_only KitPhoto bytes onto those seasons (ExternalId join). Listing ingest takes the primary flat image plus extra-images from the kit page — not only `og:image`. Club kits join via TM club id → `kit.club_id`. NationalTeam kits join via FKA team id → `kit.national_team_id` — never a Club row. Missing side or season → refuse (no kit rows, no R2 writes). Join workflow composes the two vendors; Cross MCP wraps that later. Does not use Seed proxy / Decodo. `FKAPI_BASE_URL` is the Coolify **FK listing HTTP** origin (`seed-fk-listing`, `GET /kits` — ADR-0041). That is not sunr4y/fkapi (`/api/kits`). Staff **Fetch kits** is Nest `POST /v1/admin/catalog/clubs/:clubId/seasons/:seasonId/kits/fetch` → listing `POST /ingest` (Bearer `FK_LISTING_INGEST_TOKEN`). Nest does not import `@kit/seed-*`. Listing HTTP reads Wayback (prefix CDX ∪ archived season index) and fails closed (ADR-0041). Join without `FKAPI_BASE_URL` sets `SEED_FK_FETCH=fixture` (not a silent default).
_Avoid_: scraping FK with no TM sides; treating fixture FK as live archive ingest; showing archive bytes on Expo, Astro, or OG; merging TM and FK into one MCP tool before Join workflow; stuffing national kits onto a Club row; routing FK through Decodo; joining Denmark kits with Transfermarkt `verein/3436` as a club id; asking Nicklas for a public FKApi URL that does not exist; deploying sunr4y/fkapi as the Join origin; treating an empty 200 `{ kits: [] }` as live archive success; treating a live FKA kit without a snapshot as a Nest/parser miss

**kc_seed_mcp**:
Cursor server id for Seed MCP. Cross MCP accept is Streamable HTTP (`SEED_MCP_URL` + Bearer `SEED_MCP_TOKEN`). Stdio (`seed_apify` + `seed_fk`) is the predecessor and stays as a local debug binary — not the accept. Not Coolify MCP. Not default PI-worker MCP.
_Avoid_: naming the server `seed` in Cursor config; a second Cursor id for the HTTP server; mixing Coolify tokens into the Seed MCP process; using Coolify `control` for ingest scope; treating stdio `GetMcpTools` as Cross MCP done

**Coolify MCP**:
Cursor MCP server for the Coolify host catalog — Docker and host management only. Desktop or Cloud Agent wiring. Not installed on the PI worker. Not ingest.
_Avoid_: treating Coolify MCP as factory dispatch; mixing Coolify tokens into Seed MCP; using Coolify `control` as the seed interface; sharing Coolify’s MCP URL with Seed MCP

**Catalog peek**:
An unstyled HTML page on Nest (`GET /v1/catalog/peek`) so Nicklas can open a URL and see Seed run results: season, club names, squad counts, kit identity and photo counts. Not `apps/admin`, not the design system, not archive JPEGs on a public URL.
_Avoid_: building the product admin; `/to-design`; treating `GET /v1/catalog/stats` JSON as the peek; hot-linking KitPhoto bytes

**Admin SPA**:
The Vite + React operator surface (`apps/admin`). Same Identity as Expo. Chrome in English. CatalogLabel in this surface is requested as `en` (fallback `mul` → `en`). Never indexed. KitPhoto may render here; never on Expo, Astro, or OG. Club drill Jerseys can **Fetch kits** for the selected season; kit drill nests occasion kits as Variants.
_Avoid_: Catalog peek as the product admin; a second login product; Expo as the operator UI; Danish chrome as the admin default; dash.better-auth.com as staff chrome

**Identity**:
The one User sign-in for Expo and Admin SPA. Nest embeds Better Auth against our Postgres. That `User` row *is* the Better Auth user (same UUID). Their session and account tables sit beside it — not a second user table.
_Avoid_: a parallel staff or Better Auth account table; calling Staff access the login; Better Auth Cloud as the identity store

**Auth session**:
A server-side Better Auth session on that User. Clients send it as Bearer. The collector can revoke all of their own sessions from Profile. Staff can revoke a collector’s sessions on the Admin drill and their own on the Admin account.
_Avoid_: a 7-day JWT that cannot be revoked; cookie-only Admin beside a different Expo token; JWT as session truth; staff-only revoke; collector-only “log out here”

**Social login**:
Google or Facebook on the same User — Expo native idToken and Admin. A verified provider email auto-links to the existing User. Not a second account.
_Avoid_: Apple in this increment; one User row per provider; treating the provider as Staff access; asking before link when the provider email is verified

**E-mail code**:
Six-digit single-use code mailed to an address on the **Kom i gang** sheet. A correct code creates the collector when none exists, marks the email verified and opens a session; it also signs in a collector who was created with a password. It expires and is refused after an attempt limit; a resend invalidates the previous code. Requesting one answers the same for a new and an existing email. The collector app has no password; Staff login in `admin` keeps its own.
_Avoid_: magic link; OTP in UI copy; a password field next to it; telling the caller whether the email has an account

**Email verification**:
A Social login whose provider already verified the email counts, and so does a correct **E-mail code**. Password sign-up no longer exists for collectors (KIT-276); it survives only for Staff login in `admin`. Not Staff access.
_Avoid_: a second verify after Google, Facebook or an e-mail code; treating `role=admin` as verified

**Password reset**:
Signed-out email link that sets a new password on the same User. Superseded for collectors (KIT-276): the collector app has no password, no reset and no change-password; sign-in is an **E-mail code** or a social login. It stays an `admin`-only path for Staff login. Stored collector passwords are left untouched and unused.
_Avoid_: reset as a second account; SMS reset in this increment

**Auth event**:
A persisted Identity fact: sign-in, sign-out, failure, password reset, provider link, lockout. Shown on Auth ops, the Admin collector drill, the staff’s own Admin account, and the collector’s own Expo Profile under settings — not an own-Profile drill and not on Peer profile.
_Avoid_: Peer profile; a second Profile tab for history; treating Sentinel as the only log; stuffing events into `User.role`

**Auth throttle**:
The persisted Identity door on public writes (login, register, reset, social): independent per-email and per-IP buckets plus a coarse global cap in our Postgres. Over the limit is 429 and an Auth event lockout. Not the `pg.Pool` queue, not Better Auth’s HTTP `rateLimit`, and not Sentinel.
_Avoid_: one combined `IP+email` key; memory-only counters across instances; treating Auth events as the brake; waiting on `dash.better-auth.com`

**Auth security**:
Sentinel detections (credential stuffing, bots, impossible travel, and the rest they emit) pulled into Admin SPA. Staff never opens dash.better-auth.com.
_Avoid_: iframe of their dashboard; calling `User.role` a detection; Expo as the security console

**Auth ops**:
The Admin SPA page under User Data that lists Auth events and Auth security for the product. English chrome. Not a third waffle tile and not Better Auth’s hosted dashboard.
_Avoid_: dash.better-auth.com; Catalog peek as auth ops; a second operator login; a waffle place beside Master Data and User Data

**Collector**:
A User in Expo. The same row can later hold Staff access. Not a separate account type.
_Avoid_: a dedicated admin user table; a Better Auth user beside `User`; locking `role=admin` out of Expo

**Waitlist signup**:
An e-mail left on the public landing page (Astro) before the app is out, with where on the page it came from. Stored lower case in **`waitlist_signup`**, one row per e-mail. Not a Collector and not linked to a User. A signup also asks for the newsletter, launch notice included; it is **Newsletter consent** only once confirmed from the mail. A row without a consent text version was made under the old promise and may get the launch mail only. `POST /v1/waitlist` is public and capped per IP; a known e-mail gets the same answer as a new one.
_Avoid_: creating a User or Identity from a signup; sending anything but the launch mail to a row without confirmed consent; telling the caller whether an e-mail was already on the list

**Newsletter consent**:
Confirmed permission for marketing e-mail from KitCollective to one address, withdrawable at any time. The launch notice is part of it. Given under one **consent text version**: an immutable record of the Danish text the person was shown (`newsletter-da-1` is the first).
_Avoid_: counting a signup as consent before it is confirmed; editing a published consent text instead of adding a version

**Consent ledger**:
The insert-only history that proves **Newsletter consent**, in **`marketing_consent_event`**. The e-mail is the subject. The state of an address is its latest `confirmed`, `withdrawn` or `suppressed` event per purpose; with none there is no consent, and `requested` and `confirmation_sent` change nothing. There is no status column. No IP address and no user agent.
_Avoid_: updating or deleting an event (only the retention job may delete); deleting the proof together with the **Waitlist signup**

**Profile** (UI: **Profil**):
Own collector place in Expo tab slot 5 — identity card, favorites drill, and settings under one person tab. Own Auth events and “log out everywhere” live under settings. Since 2026-12-01 the identity card leads with the collection: the Collector's newest UserJerseys, how many there are, and the **Sides collected** (the distinct Clubs and NationalTeams among the Collector's own UserJerseys, private ones included, counted from the own jersey list; nothing new is stored). Not Peer profile.
_Avoid_: copying Vinted marketplace account chrome; KC monogram as the collector Avatar; treating details stub as the product peer profile; Auth events on the identity card

**Peer profile**:
Another collector's public place: Avatar, Handle, About me, location per Vis by, and a 4:5 grid of that collector's non-private UserJerseys. No settings, no Favorites-of-theirs. Entries include Search Handle hit, foreign UserJersey detail owner, and the More sheet in a Conversation. One action: write to the collector. Overflow can report / block (**Rapportér** / **Blokér**; same Moderation as Inbox). A blocked peer is not shown — no grid, no profile, both directions.
_Avoid_: mirroring own Profile settings; showing private copies; a second details stub as the only peer surface; browse that ignores block

**Private profile facts**:
Birthday and gender on the collector's own account. Optional, never shown to other collectors, used only for aggregate statistics, clearable, and deleted with the account. Not part of Peer profile.
_Avoid_: showing them publicly; requiring them; using them to target a collector

**Handle**:
The collector's unique public name on Profile and in Inbox thread rows. Assigned at register from the email local-part with a numeric suffix on collision — same rule for E-mail code and Social login. Never the email. Never the provider display name. Availability is `yours`, `available`, or `taken`.
_Avoid_: raw email as the thread-row name; a second login identifier; Google name as Handle; asking for a Handle before first session; success-green availability chrome

**Private UserJersey**:
Owner-set hide on one UserJersey. Default after Save is visible (not private), unless the Collector has turned on **New jerseys are private** in Settings (off by default); that applies to jerseys saved afterwards and changes none already saved. Setting private clears open for bids — the two never stay on together. When private, other collectors must not see it on Search, on a Peer profile grid, via foreign detail GET, or as a Match target. The owner still sees it on own Collection.
_Avoid_: using biddingEnabled as privacy; soft-hide without a column; treating Take-down as privacy; private-by-default Save as the default for everyone; private + open for bids at once

**Jersey visibility** (UI: **Privat** / **Synlig** / **Åben for bud**):
The one choice an owner makes about who can see a UserJersey and whether it takes Bids (decided 2026-12-01 by Nicklas; it replaces the two switches on own UserJersey detail). A UserJersey is in exactly one state. **Private** is a Private UserJersey. **Visible** is seen by other Collectors and takes no new Bid. **Open for bids** is seen and takes Bids. It is not a new stored field: it reads the two existing columns, `private` and `bidding_enabled`, as private = (true, false), visible = (false, false), open for bids = (false, true). The fourth pair (true, true) is not a state; the API never writes it. Save gives visible, or private when **New jerseys are private** is on. Accepting a Bid moves open for bids to visible.
_Avoid_: a fourth state; a second place that sets private or open for bids on its own; a new visibility column beside the two that exist; "public" as the name of the visible state; calling the visible state "closed" in copy

**Search** (UI: **Søg**):
Compass tab (slot 2). Home is a magazine of shelves (clubs, open for bids, collectors, and more jerseys) over non-private foreign UserJerseys — not a single flat grid as the only chrome, and not Trøjer|Katalog|Samlere home tabs. Typeahead replaces or covers that magazine with hits for master data and Handles; choosing a hit opens a drill. Own-collection find stays on Collection and collection shortcuts. Browse, catalog drills, Peer profile, and Send bid stay free of Entitlement in this feature. Blocked peers' copies and profiles are omitted. Product name is Search — not Discovery.
_Avoid_: Discovery as the place name; find-in-own-collection as Search's primary job; limiting Search to open-for-bids rows only; Trøjer|Katalog|Samlere as three equal home tabs; paywalling Search browse in this feature; showing a blocked peer in results; treating prototype A (grid-only) or B (mode tabs) as the locked home

**Privacy choices** (UI: **Privatlivsvalg**):
Two switches that change what Search does. **Suggestions from my collection** (on by default): Search shows the Collector's own sides as Dine hold and puts jerseys from those sides first among open for bids; off, neither is ordered by the Collector's jerseys. **Remember what I have seen** (on by default): other Collectors' jerseys the Collector opens are kept, the latest eight, and shown as Senest sete on Search; turning it off deletes the list in the same write and records nothing while off. A remembered jersey that is made private, deleted or belongs to a blocked peer is not shown.
_Avoid_: a switch that only stores its value; keeping the list while off; showing a private jersey because it was once seen

**Collection export** (UI: **Hent din samling**):
The Collector's own UserJerseys as a file, PDF with one photo per jersey or a spreadsheet (CSV). It never holds another Collector's jersey. Not the account data shown on **Mine data**.
_Avoid_: favorites or other Collectors' jerseys in the file; a public link to the file

**Search catalog drill**:
A master data landing under Search for Club, NationalTeam, Kit, or Player: identity chrome plus a grid of non-private UserJersey copies that match that grain. Kit means catalog shirt design (side · season · type), not one UserJersey. Kit drill lists only copies with `catalogKitId`. NationalTeam is a sibling of Club (identity + jersey grid) — not stuffed into the Club drill. League and Season are not own landings — typeahead may filter the jersey home. On the Club and NationalTeam drills (decided 2026-12-01 by Nicklas) one card is one UserJersey however many photos it has, a row of seasons filters the grid without leaving the drill, and a wish tile starts a Wishlist row for that Club or NationalTeam. The grid still lists every non-private copy; the copies open for bids come first and are marked as such. The season row lists only seasons from which at least one Collector has a non-private copy, and it is a filter inside the drill, not a Season landing. The Player drill has no season row and no wish tile. Not Admin. Not Astro. Not own Collection.
_Avoid_: League/Season landings in this feature; treating Club search as the only name for a national side; treating the drill as a KitPhoto gallery; serving archive bytes on the drill; conflating Kit drill with UserJersey detail; inventing an "unknown Kit" bucket for null catalogKitId

**UserJersey detail**:
Full-screen view of one UserJersey: one scrolling column with a 4:5 photo (swipe between photos), then title, player and facts. Own and foreign share that column (decided 2026-10-10; it replaces the immersive photo stage with a bottom sheet). **Own**: Jersey visibility as one three-step choice (2026-12-01; until then two switches, Privat and open for bids), every fact edited on its own (patch), delete. **Foreign**: Favorite, owner → Peer profile under the facts, Send bid CTA when open for bids (separate stack screen), the collector's own pending Bid in place of that CTA once sent, and a way to write to the owner without a Bid. Overflow report / block (**Rapportér** / **Blokér**). Not the Send bid form itself. Not a Search catalog drill.
_Avoid_: Send bid as the only foreign view; price overlay on the photo; editing someone else's copy; a separate edit screen; requiring an Inbox thread before report/block; the immersive stage with a bottom sheet

**Favorite** (UI: **Favorit**):
A saved foreign UserJersey — another collector's shirt on the Profile favorites grid. Not own Collection tiles. Not a Wishlist row.
_Avoid_: marketplace listing chrome; owner handle on the favorite tile; treating a Favorite as a wish

**Wishlist**:
A collector's structured want: catalog facets combined with AND. V1 facets are club **or** NationalTeam (xor), season, type (at least one set) and optional size. Not a saved UserJersey and not a Kit row. This increment's Entitlement gate is Wishlist CRUD plus match-job and match-push — not Search or Send bid.
_Avoid_: Favorite as the want list; free-text wish; a Kit as the only shape; paywalling Inbox in this increment; player or country facets in v1

**Wishlist tab** (UI: **Ønsker**):
The Wishlist place in Expo: its own tab (slot 4). Without a live Entitlement the tab shows what the feature does and one way to start; with one it lists Wishlist rows with their Matches. A wish can also be started from a Search Kit drill (**Ønsk denne**). Not Inbox. Favorite stays under Profile.
_Avoid_: a sixth tab; entry from the Collection header (the earlier placement); treating the tab as Favorites; a paywall that opens just because the tab was opened

**Match**:
A hit when another collector's bidding-enabled, non-private UserJersey satisfies a Wishlist row's AND facets. OS push deep-links to that UserJersey. In-app the Wishlist row shows the hit, and unseen hits count on the Wishlist tab badge. The activity list stays Bid only. Own copies never match. Private copies never match.
_Avoid_: matching a closed copy; matching a private copy; matching a seed Kit with no UserJersey; matching the owner's own Save; a Match card on the activity list

**Offer**:
Admin-owned Billing catalog: which month and year IAP product ids are live, whether Nest-trial is on, and trial days. This increment includes a minimal Staff page for those fields. Display price comes from the store SDK. Admin does not set the kroner Apple or Google charge.
_Avoid_: a DKK price column as IAP truth; hardcoded SKUs in Nest; calling Offer a User.role

**Nest-trial**:
An Entitlement Nest writes with source `trial` for N days when Offer says trial is on and the collector has not used trial. It starts only when the collector taps **Start gratis prøve** on the paywall (decided 2026-10-10; before that, on first opening the Wishlist tab or tapping add). It takes no payment and renews nothing: when it ends the collector is in Lapse until they buy. The collector is reminded the day before it ends. Not an App Store or Play introductory offer. Restore remains IAP.
_Avoid_: starting the trial by opening the Wishlist tab; treating trial days as App Store Connect metadata; a second User.role for trial; requiring a UserJersey before trial; asking for a plan before the trial

**Lapse**:
When Entitlement expires, Wishlist rows remain. Match-job and match-push stop. The collector can view and delete rows. Create and edit require a live Entitlement. Collection, Search, and Send bid stay as they are.
_Avoid_: deleting Wishlist rows on expiry; locking view/delete behind the paywall; paywalling Collection

**Comp**:
An Entitlement Staff writes from Admin with source `comp` and an expires date. Support and demo accounts. Not Staff access and not an IAP receipt.
_Avoid_: granting paid Expo features via `User.role`; requiring sandbox IAP for every operator demo

**Match-push prompt**:
The OS push permission is asked when the collector saves their first Wishlist row. Not at register, not at first Wishlist tab open, not after the first Match. The one other ask is **Sorting-done offer**. Profile Notify prefs remain the in-app switches.
_Avoid_: a launch push wall; asking only after a Match was already missed

**Sorting-done offer**:
While bulk photos sort, the sorting screen offers "Giv mig besked, når bunkerne er klar". The OS prompt comes only when the collector taps it, never by itself. A yes registers the phone and records the Collector's yes to push (`user.push_enabled`); the topic switches under **Notifikationer** decide what is sent. Decided 2026-11-30.
_Avoid_: an automatic prompt when sorting starts; promising a push when none can be sent

**Inbox** (UI: **Indbakke**):
The collector messages place in tab slot 4 (envelope). One list: incoming Bid that wait for an answer first, then one row per Conversation (decided 2026-10-10; it replaces the separate messages and activity views). Since 2026-12-01 (decided by Nicklas) the waiting Bids are shown as one row per UserJersey, not one per Bid: the row says how many Bids wait on that UserJersey, who gave the highest, and its amount. The row opens the list of the Bids that wait on that UserJersey, highest amount first; a Bid is still answered in its Conversation, never on a list. The Bids themselves are unchanged; each still lives in its own Conversation. Not the Wishlist tab, not a general notification tray.
_Avoid_: heart / wishlist chrome in slot 4; a Match card in Inbox; messages | activity tabs; using the Collection header for inbox unread

**Entitlement**:
Nest-owned Billing fact on a User: paid collector plan yes/no, expires, source (`iap_apple` / `iap_google` / `trial` / `comp`, later `stripe`). Orthogonal to Staff access. Absence is the free Collector. Not a `User.role` and not a plan column on User.
_Avoid_: stuffing the plan into `User.role`; treating `role=admin` as paid; Tier one/two/three before a second SKU; Expo or Auth session as billing truth; calling the store chrome "Premium" a schema name; Admin DKK as the charge amount

**Conversation**:
The one thread between two collectors (decided 2026-10-10; before that, one thread per UserJersey). It holds every message and every Bid between them; each Bid names its own UserJersey. Created when the first Bid or the first message is sent. A message needs no Bid: a collector can write from a foreign UserJersey detail or from Peer profile. Deleting a UserJersey does not delete the Conversation. Staff sees who takes part, the UserJerseys, the Bids and the reports under Conversations in Admin, never the messages; Staff reads the messages only of a Conversation a Report names, with a reason, and each read is in the Staff audit log (ADR-0075, built 2026-12-03).
_Avoid_: one thread per UserJersey; two parallel inbox tables; fake threads to avoid empty state; Staff reading a Conversation no Report names

**Bid** (UI: **bud**):
A collector-to-collector bid message in a Conversation about one UserJersey — an integer DKK amount, not payment or checkout. Since 2026-12-01 (decided by Nicklas) the bidder may write one optional **Bid note** with it, a short text that travels with the Bid to the owner. The Bid note is part of the Bid itself (decided by Nicklas 2026-12-01): it is stored on the Bid, sent in the same write, and is not a message of its own. It cannot be answered or reported apart from its Bid, it raises no notification of its own, and the Conversation's latest event stays the Bid. A Bid note is at most 280 characters, and one that is empty or only spaces is no note. A Bid with no note is a Bid as before. **Bid note** is the term in code (`bidNote`); do not call it a message, comment or text. Accept/decline records outcome in the thread; no money moves in this product gap.
_Avoid_: price overlay on Collection tiles; treating a bid as a marketplace purchase

**Accepting a Bid** (decided 2026-10-10) closes the UserJersey for new Bid (open for bids turns off) and declines every other pending Bid on it. The owner may turn open for bids on again.

**Deal** (UI: **Handel**):
The guided steps two collectors follow after an accepted Bid: address and payment method, paid, payment confirmed, shipped, received. Money and parcels move outside KitCollective; the product stores the steps and, for that deal only, the buyer's address. Designed 2026-10-10, not built: it waits for its own spec and for rules on consent, retention and deletion of the personal data.
_Avoid_: calling it checkout or payment; holding money; showing the address before the seller has confirmed the payment; building it inside the Inbox effort

**Staff access**:
Authorization on that same User that opens Admin SPA. Stored as `User.role` `admin`. Not a second login and not a second column. Two roles are decided and not built (ADR-0076, proposed): **owner** is the stored value `admin`, **support** is a new value that cannot change Staff access, the Offer, settings or ingest. An admin may promote or demote another User; not themselves, and not the last admin.
_Avoid_: a second IdP; a parallel `staff_access` column; calling the grant authentication; locking admins out of Expo; self-demote; demoting the last admin

**Take-down**:
Removing one UserJersey and its UserJerseyPhoto bytes. Its patches, Vision logs and jersey drafts go with it, and so does every Favorite another collector holds on it (it disappears from their Profile); its pending Bid are declined. The User remains. Not a Kit delete. Not a hide flag.
_Avoid_: unpublish; soft-hide without a column; deleting the collector by default

**Hidden by Staff**:
A reversible state Staff sets on one UserJersey, with a reason. Other Collectors do not see it, wherever they would not see a Private UserJersey; the owner does, with a notice. Not the owner's Jersey visibility, and not a Take-down. Staff hides and restores it on the Collector jersey drill in Admin (ADR-0074).
_Avoid_: setting the owner's `private` from Staff; calling it unpublish or soft delete; using Take-down when the decision may be reversed

**Suspended**:
A reversible state Staff sets on a User, with a reason. The Collector cannot sign in, their Auth sessions are revoked and their mail and push stop, all but the sign-in code, which is how they learn that sign-in is refused. For other Collectors it works as a block does. Not a deletion. Nobody suspends themselves or the last Staff account that is not suspended. Staff suspends and lifts it on the Collector drill and the report drill in Admin (ADR-0074). Suspending also declines every pending Bid in their Conversations, and a lift reopens none. Built 2026-12-02.
_Avoid_: ban, disable or deactivate as terms; deleting the Collector; a separate visibility rule beside the block

**Report** (UI: **Rapportér**):
One Collector telling Staff about another, stored in **`moderation_report`** with a reason and, when filed from a thread, the Conversation. It is not a block and changes nothing the Collectors see. A report stays when either Collector deletes their account, with the deleted account's id and nothing behind it. A report is **open** until Staff closes it as **actioned** or **dismissed**, with a note; Staff reads and closes them under Reports in Admin. Naming the UserJersey it was filed from is decided 2026-12-01 and not built.
_Avoid_: hiding anything because a Report exists; telling the reported Collector who filed it; a Report as a Linear or Notion item

**Staff audit log**:
The append-only record of Staff actions: who, what, on whom or what, before, after, why and when. Opening a reported Conversation is an action. Not the Auth events, which record what the User did. Built 2026-12-02 for every Staff action in Admin; Staff reads it under Audit in Admin.
_Avoid_: editing or deleting a record; message text or photo bytes in a record; calling Auth events the audit log

**Product event**:
One thing a Collector did in the app, sent to PostHog only while their Analyse consent is on: a business event from Nest (`jersey_saved`, `bid_sent`) or a UI event from the app (a screen, a step left). Named `object_action` in the past tense; its properties are ids, numbers and closed values (ADR-0078).
_Avoid_: tracking without consent; free text, e-mail, handle, message text or photo URLs as properties; counting from PostHog what the database already counts

**Event catalogue**:
The list in code of every Product event and its properties, each tied to the product question it answers. An event not in it is not sent.
_Avoid_: tracking every tap; an event added straight into a screen

**Error report**:
What Sentry receives when the app or the API fails: the error, the release and the user id, never personal data or a session replay. Sent without consent, since it is needed to run the app (ADR-0078).
_Avoid_: e-mail, handle, IP, message text or photos in a report; reporting from Admin or the web

**Product health**:
A System place in Admin that shows a fixed set of numbers Nest reads from Sentry and PostHog: top errors, drop-off per step of adding a jersey and searches that found nothing, each linking out. Not an embedded dashboard (ADR-0078).
_Avoid_: PostHog or Sentry keys in Admin; a second count of what the database counts

**Signal**:
One dated piece of raw evidence about collectors or the market (a quote, a review, a metric shift, a Vision eval result). Lives in Notion, owned by Nicklas. Not `signal-up`, which is an agent filing an out-of-scope finding as a Linear Triage issue. A `signal-up` issue may be the source of a Signal, never the reverse.
_Avoid_: calling a `signal-up` issue a Signal; a Signal as a ticket or a spec; rewriting the quote into an opinion; names or profiles of private persons on a Signal

**Role subagent**:
Implement-phase craft owner spawned by the implement lead when the slice needs that craft. v1 roles: **Frontend**, **Backend**, **DevOps**. Stack-named helpers (`react-expo`, `backend-nest`, `db-drizzle`, `ui-ux`) are aliases of those roles.
_Avoid_: Expo, Nest, or design-system as agent ids; spawning all three roles on every slice; a fourth Data role

**Area skill**:
Stack niche loaded on demand by a Role subagent. v1: Expo (`.cursor/skills/area-expo`), Nest (`.cursor/skills/area-nest`), design-system (`.cursor/skills/area-design-system`). Not Linear agents and not helper filenames.
_Avoid_: treating Area skills as spawnable agents; loading every Area skill on every Role

**Frontend**:
Role subagent for collector UI, Expo screens, layout, and copy. Loads the design-system Area skill before Expo leaves. ui-ux principles live here.
_Avoid_: a fourth UI role; inventing tokens the lock does not name

**Backend**:
Role subagent for Nest `/v1`, auth, and **Data/Drizzle** (schema, migrations, CatalogLabel) in v1. Loads the Nest Area skill when HTTP/auth is in scope.
_Avoid_: a fourth Data/Drizzle role; `apps/mobile` importing `packages/db`

**DevOps**:
Role subagent for GitHub Actions, Environments, Coolify, EAS channels, and lane secrets.
_Avoid_: a second Nest worker deploy; production secrets in staging

**Implement parent**:
The implement lead session. Owns Role subagent spawn, the PR, the workpad, and the move to In Review. Writes `### Validation` from the pre-review gate.
_Avoid_: Hy3 as `PI_MODEL`; Scout or Gate flipping In Review; treating stack names as the spawn roster

**Scout**:
Read-only Pi subagent before implement writes. Required on every implement job. Maps files, seams, and risks. Sends paths and grep snippets only.
_Avoid_: editing; opening a PR; moving Linear status; dumping whole files or the workpad to OpenRouter; inheriting Composer; skipping when `OPENROUTER_API_KEY` is missing

**Draft**:
One Pi scaffold subagent after workpad `### Composition` and before Role subagents. Pins free OpenRouter coding models (`minimax/minimax-m3:free`, then `z-ai/glm-5.2:free`, then paid Flash `deepseek/deepseek-v4-flash-0731` → `z-ai/glm-5.3-flash`) with Hy3 then Composer fallbacks (Laguna remains in the balanced free rotation as a paid free-chain step). Writes boilerplate under write-scope only (stubs, types, rote shells, Composition mirrors). Parent and Frontend/Backend/DevOps still own correctness, TDD green, and sensitive seams. Skip Draft on cheap/Spec/first-pass resume (with Skip Scout), when Model route says Skip Draft (critical), and when the slice is auth/IAP/Vision-only.
_Avoid_: Draft as `PI_MODEL`; Draft owning auth/IAP/Vision/secrets; replacing Frontend/Backend/DevOps; skipping Role subagents after Draft; treating free primary as hard-fail when rate-limited; omitting Hy3/Composer fallbacks

**Model route**:
Cheapest-capable routing across implement gates. Before spawn, a rule heuristic scores slice complexity (`simple` | `standard` | `critical`) from write-scope, Role spawn, path count, and critical keywords (auth/IAP/Vision/secrets/billing). Optional host env `HARNESS_MODEL_PROFILE` (`economy` | `balanced` | `premium`, default `balanced`) shifts aggressiveness: **balanced** sets parent `--model` to free/cheap rotation for simple only (critical + Roles stay Composer); **economy** is OpenRouter-only for every tier — never `cursor/composer-*` — with role pins: Scout/Roles/Slop → Hy3; Builder **simple** → DeepSeek Flash else Hy3; Optimizer → DeepSeek Flash; Frontend → GLM 5.3 Flash (multimodal for optional design PNG spot-check); Draft keeps free primary with Flash then Hy3 fallbacks; factory-checker/land → Hy3. Temporary frontmatter pins restore after Pi. Gates: plan (Scout/Hy3) → scaffold (Draft free rotation) → implement (profile + tier) → verify (Hy3 then free/Flash rotation; Mechanical close stays harness-owned). Cheap rotation on 429: MiniMax M3 free → GLM 5.2 free → Laguna S 2.1 (`poolside/laguna-s-2.1`) → DeepSeek Flash → GLM 5.3 Flash → Hy3 → (balanced/premium: Composer; economy: MiMo). Route decisions + outcomes persist in SQLite `route_runs` for retro tuning (`token-report --routes`).
_Avoid_: prompt-only routing while parent stays Composer on simple; one model for every gate; stalling the stay on a single free 429; Draft as `PI_MODEL`; treating heuristic score as invoice truth; leaving Composer in an economy chain or helper pin

**Gate**:
Superseded by **Mechanical close**. Implement must not spawn the Gate Pi agent. Harness owns rebase, format apply, typecheck touched (yellow), and required GitHub wait after implement exits.
_Avoid_: spawning Gate; treating a Pi Gate report as the pass verdict; Linear CLI from Hy3 for pre-review

**Mechanical close**:
Harness-owned format apply, rebase-on-conflict, and GitHub wait after implement Pi exits. `pnpm format` / `biome check --write` runs in-process; a CONFLICTING PR during the wait is rebased in the same slot. Logic CI (anti-slop, typecheck, assertions) still cheap-retries Pi. UI implement appends a slice excerpt of `docs/design-system.md`, not the whole lock.
_Avoid_: a 30-minute wait on a dirty PR then a new try; dumping the full design lock into every helper; treating format CI as a Composer job

**First-pass pack**:
Ticket-derived slice brief (paths + Do not + prior fails + top Hermes lessons) and Scout `### Composition` paths. Full implement loop is Scout → Composition → Draft (once, free OpenRouter scaffold) → helpers one at a time; no Pi Gate. Checker tags registered classes `[first-pass:<id>]`. Same Standards/Slop class 2× → workpad requires land in `.pi/first-pass-classes.json`. Worker scan uses registry only. Incomplete checker `### Review feedback` (missing Spec/Standards/Slop axes) while the PR is green re-runs factory-checker in-slot (cap 2), then parks for human — never a full implement tree. Factory-checker gets a harness-injected review snapshot (capped issue description + three-dot diff); readonly `git` bash fills gaps only — no full `CONTEXT.md` dump, no `gh pr checks` poll in Pi. Spec-only checker fails use slim resume (Skip Scout/Draft/helpers). Pi spawns use `--no-context-files` (no AGENTS.md dump). Token runs log model/input/output/costUsd to harness JSON + workpad ring + `/health.tokenRuns` + durable SQLite (`KIT_TOKEN_DB_PATH`) keyed by identifier/issueId/sessionId (Cursor Composer/Grok list rates, OpenRouter free at $0, or reported usage cost).
_Avoid_: inventing product scanners in `first-pass.mjs`; treating every checker fail as a full Scout+Draft+helpers tree; bouncing incomplete workpads to In Progress; parallel helper fan-out; spawning Gate; checker rediscovering the whole diff via bash; reading full CONTEXT on every spawn; treating list-rate costUsd as invoice truth

**Hy3**:
OpenRouter model `tencent/hy3` for Scout (primary), no-think. Economy Builder (standard/critical), Frontend/Backend/DevOps/Slop, and factory-checker/land also pin Hy3. Gate (legacy pin) uses `xiaomi/mimo-v2.5-pro` as primary and Hy3 as first fallback. Scout falls back to MiMo-V2.5-Pro then DeepSeek Flash / Composer. Draft uses free OpenRouter coding models first, then DeepSeek Flash → GLM 5.3 Flash → Hy3, then Composer — not Hy3 as Draft primary. Economy Optimizer pins DeepSeek Flash; economy Frontend pins GLM 5.3 Flash (native multimodal) for optional Read of at most two cited design PNGs — not a whole-app visual audit, not product Vision (jersey CV). Missing `OPENROUTER_API_KEY` fails those subagents closed (the implement job fails). Prefer OpenRouter Exacto when the client can set it; otherwise the default route to that model id is enough. Last fallback is `cursor/composer-2.5` — not Kimi, not Hy4. Role subagents and Slop pin `cursor/composer-2.5` on disk; an omitted `model:` makes Pi use Kimi; economy rewrites pins for the stay.
_Avoid_: stealth/ox-alpha; Kimi as Scout/Gate/Draft fallback; omitting Role `model:`; free Draft models for Frontend/Backend ownership; Hy3 for planner; blocking the slice on Exacto; pinning Scout/Gate to Hy4 as the default; pinning Draft to a free model without Hy3/Composer fallback; economy factory-checker on Hy3 without `OPENROUTER_API_KEY`; Frontend touring unrelated screens for “consistency”

**Coding job**:
A factory role on the coding slot: implement, factory-checker, auto-merge, or land. Not planner. Auto-merge and land do not spawn Pi.
_Avoid_: treating a Linear claim as a Pi spawn; planner as a coding job

**Planner job**:
Linear-only skip/claim. Own mutex. Wakes on webhook or poll. Does not spawn Pi. May run while coding jobs are live.
_Avoid_: enqueueing planner on the coding mutex; calling planner a Pi session

**Intake job**:
Hourly Linear-only scan of open KIT Triage on the planner mutex (`PI_INTAKE_POLL_MS`, default 1 hour). Promotes well-formed slices, consolidates related leftovers, comments unshaped Sentry. Never claims In Progress. Never spawns Pi. Never sets Linear Agent to Cursor.
_Avoid_: filing leftovers into Backlog with `ready-for-agent`; treating Intake as planner claim; running Intake on the coding slot

**Auto-merge**:
Worker moving Approval → Merging when the PR is MERGEABLE, required checks are green, and Loop cap is clear. Pi delegate is not a gate. On refuse, writes one workpad note and one role comment. Runs on the coding slot with no Pi. Land still merges to development. Nicklas can still move Merging himself.
_Avoid_: force-push; merging to staging or production; treating Auto-merge as land; requiring Pi delegate for flip

**Role comment**:
One new top-level Linear issue comment per factory role transition (planner claim, implement → In Review, checker pass/fail, Auto-merge, land). Separate from the workpad.
_Avoid_: a new comment per tool call; duplicating workpad Review feedback on checker fail

**Description AC**:
Checker pass ticks `[x]` on Acceptance criteria in the issue description and writes one verdict comment per criterion. Rewrites stale lines and comments why — never silently ticks unmet text.
_Avoid_: implement ticking description AC; checker pass without updating description when criteria are met

**Loop cap**:
A try is one In Progress stay that reaches In Review (local Gate clean, required GitHub checks green, PR open). Cheap in-slot format/CI re-spawns are not tries. `reviewLoops` increments when checker or land sends the issue **back** to In Progress. `ciFailCycles` is not incremented on in-slot CI retry. Either counter at five blocks Auto-merge. Counters live under workpad `### Loop counters`. Missing counters fail closed.
_Avoid_: counting cheap format/CI Pi re-spawns as tries; a retry-cap hold that skips resume; treating maxBuffer as format-red

**Idle timeout**:
A spawned Pi child with no close and no stdout for 45 minutes (env `PI_JOB_IDLE_MS`) is hung. The harness kills it and frees that coding slot. After Pi emits `agent_end`, the worker kills within `PI_AGENT_END_GRACE_MS` (default 8 seconds) if the child has not closed — that is not Idle timeout and does not Park.
_Avoid_: wall-clock as the only hang signal; leaving the mutex held after kill; waiting out Idle timeout after `agent_end`

**Timeout park**:
The worker moving that hung coding job to `Approval` with `ready-for-human` after Idle timeout (Parked was removed, ADR-0057), with `### Review feedback` and `### Waiting` on the existing workpad. Resume is a human status change to `To-do`.
_Avoid_: planner unparking; Canceled for a hang

**Issue worktree**:
The git worktree for one issue at `/var/lib/kit-pi/worktrees/KIT-n`. The coding-job cwd. Not a second Pi host.
_Avoid_: sandbox as a synonym without saying worktree; one shared checkout for every issue

**Worktree reap**:
Remove that Issue worktree when the issue is Done (merged), Canceled, or Timeout park. The bare mirror stays. A later checkout creates the tree again.
_Avoid_: deleting the mirror; leaving KIT-n after land; treating a human Park as reap

**Capacity gate**:
Before a coding-job spawn, free RAM and worktree-volume disk must clear env floors (default 2 GB RAM, 5 GB disk). If not, the job stays queued and the worker comments the issue; status does not change; not Timeout park.
_Avoid_: starting Pi when the box is full; Approval for a capacity wait; Prometheus as the gate; a new comment on every retry

**Worker health**:
GET /health on the PI worker. HTTP 200 if the process is up. JSON includes planner state, the current coding job (role + identifier) or null, capacity (ram, disk, ready), and `tokens` (last implement / factory-checker input/output per role and model, or null). Missing counts are `unknown`. Never API keys.
_Avoid_: 503 because a job is running, hung, or waiting on capacity; treating planner: active as “a Pi session is running”; inventing token numbers; logging secrets in health JSON

**Token use**:
After an implement or factory-checker Pi job exits, the worker writes input/output counts per role and model onto the existing workpad (`### Token use`). Implement parent is Composer; Scout and Gate are separate OpenRouter lines when those counts exist; factory-checker is Grok. Planner and Intake do not write model token lines (they do not spawn Pi). Unknown counts stay unknown — the job still completes.
_Avoid_: inventing 0; putting API keys on the workpad; logging planner/intake model tokens

**Implement browser**:
Headless Chromium on the PI worker for implement UI evidence (screenshots onto Linear). A Pi package on implement only, and only when the slice is UI. Not planner. Not Intake. Not Nicklas’s Desktop Chrome.
_Avoid_: browser on the planner mutex; attaching to a personal browser profile; loading browser tools on api/db-only implement

**Worker memory**:
One Hermes store on the `kit_pi` volume at `/var/lib/kit-pi/hermes`, outside every Issue worktree. Survives image rebuild and Worktree reap. Not `/root/.pi`. Not a worktree path.
_Avoid_: project-tier memory keyed on Issue worktree cwd; Cursor `MEMORIES.md` or sessionStart dump as a second source of truth

**Memory writer**:
The factory role that may call `memory_add`, `memory_replace`, and `memory_remove` on Worker memory (factory-checker in the full design). Background review, correction detection, and shutdown flush run only on the writer.
_Avoid_: implement, Scout, Gate, or helpers writing the store; land or Auto-merge as writers

**Memory reader**:
Pi roles that may search Worker memory (`memory_search`, `session_search`) but not write. Implement parent, Scout, Gate, and Role subagents in the reader slice. No background review, correction detection, shutdown flush, or `skill_manage`.
_Avoid_: side-channel writes that bypass the tool allowlist; MEMORY.md dump into the system prompt

**Memory policy-only**:
Hermes injects only a short memory policy into the system prompt — not a MEMORY.md dump, not a session_start lesson block. Repo evidence, `CONTEXT.md`, the workpad, and git ratchets still win over a Hermes hit.
_Avoid_: legacy-inject mode; treating Worker memory as factory law without a ratchet
