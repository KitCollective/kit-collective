# @kit/sam

Sam is the Coordinator (see `CONTEXT.md`). This package holds its settings, its event store, the test fakes the later Sam tickets build on (sam-01), and its Slack connection (sam-06): Bolt in Socket Mode, read only.

## Settings

Read from the environment at start; the values never live in git. A missing or invalid setting stops Sam at start with one message that lists every problem by variable name and rule. The message never repeats a value.

| Variable | Meaning | Rule |
| --- | --- | --- |
| `SAM_SLACK_CHANNEL_ID` | The Slack channel Sam works in | Required. A Slack channel id: `C` or `G`, then 8 or more capital letters or digits |
| `SAM_SLACK_APP_ID` | The Slack app whose events and clicks count | Required. A Slack app id: `A`, then 8 or more capital letters or digits |
| `SAM_SLACK_TEAM_ID` | The Slack workspace Sam works in | Required. A Slack workspace id: `T` or `E`, then 8 or more capital letters or digits |
| `SAM_APPROVER_USER_ID` | The one Slack user whose approval counts | Required. A Slack user id: `U` or `W`, then 8 or more capital letters or digits |
| `SAM_SLACK_BOT_TOKEN` | The bot token Sam posts with. Secret | Required. `xoxb-`, then letters, digits or dashes |
| `SAM_SLACK_APP_TOKEN` | The app-level token that opens the Socket Mode connection. Secret | Required. `xapp-`, then letters, digits or dashes |
| `SAM_MACHINES` | The machines runs may use, with how many runs each holds | Required. `name:capacity` pairs separated by commas, e.g. `harness:3,mac:1`. A name is lower case letters, digits or dashes; a capacity is a positive whole number; each name once |
| `SAM_WRITE_SCOPE_SOURCE` | Where a run's `write-scope:` globs are read from | Required. `ticket` or `pull-request` |
| `SAM_ENABLED` | The switch | `true` or `false`. Unset is `false` |
| `SAM_T3_PROJECT_ID` | The KitCollective project id in T3, put on every list and launch | Optional. No spaces |
| `SAM_T3_MCP_URL` | The address of the T3 hub's MCP endpoint. Secret, so it is never logged | Optional, but set together with `SAM_T3_TOKEN`. An `http` or `https` address without a user name or password |
| `SAM_T3_TOKEN` | The bearer token for the hub, issued read only. Secret | Optional, but set together with `SAM_T3_MCP_URL`. No spaces |
| `SAM_T3_MODE` | What Sam may do at the hub | `read`. Unset is `read`; nothing wider exists yet |
| `SAM_T3_TOKEN_ENDS_AT` | When the T3 sign-in ends (it lasts 30 days from issue). Not a secret | Optional. A date and time with a zone, e.g. `2027-01-11T09:00:00Z`. Unset means no expiry card |

A setting marked secret in the schema (the two Slack tokens, the T3 address and the T3 token) is redacted from every log line, from the errors start throws, and from every string Sam sends to Slack. The values are entered by Nicklas (vault playbook `sam-slack-app`), outside the repository.

## Event store

One SQLite file through Node's built-in `node:sqlite` (Node 22.13 or later, no flag, no native dependency). Migrations are forward only, counted in `PRAGMA user_version`, and run at every start; a file from a newer Sam is refused. `processed_event` is keyed by event id, so a repeated GitHub delivery or Slack click is handled once (`recordEvent` returns `false` for a repeat). `approval_id` holds the opaque ids Sam issued for merge buttons; an id is spent with one conditional update, so it works once, also across a restart.

## Approval

`createApprovalVerifier({ settings, agentUserIds, store, clock })` answers one question (sam-05): is this Slack message or click Nicklas's merge approval? `verifyApproval(event, pending)` returns `{ approved: true, via, pullRequest: { repo, number, headSha } }` or `{ approved: false, reason, detail }`. It makes no Slack or GitHub call and does nothing to a pull request; the caller acts on the answer. Sam approves only on the approver's own explicit command, never by itself, so every check fails closed. Details in [`src/approval/README.md`](src/approval/README.md).

## Slack

`src/slack/`. Bolt's `SocketModeReceiver` holds the connection; Bolt's `WebClient` posts. Sam does not use Bolt's `App` listeners, because `App` acknowledges an Events API envelope before any listener runs, and Sam must store an envelope before it acknowledges it. So the receiver hands each envelope to `createSlackAdapter(...).handle(body, ack)`, which:

1. Records it in `processed_event`, under `slack-event:<event_id>` (Events API; a retry carries the same id) or `slack-command:<trigger_id>` / `slack-interaction:<trigger_id>`. When the store fails it does not ack, so Slack sends it again.
2. Acks it. A repeat stops here: a redelivered envelope, also after a restart, is handled once.
3. Ignores it unless the workspace, app, channel and user are `SAM_SLACK_TEAM_ID`, `SAM_SLACK_APP_ID`, `SAM_SLACK_CHANNEL_ID` and `SAM_APPROVER_USER_ID`.
4. Acts on it:

| Envelope | What Sam does |
| --- | --- |
| `/sam`, or a mention of Sam with the word status (not from a bot or an app) | Posts the status answer in the channel: Venter på dig, Kører, Færdigt siden sidst, from a `StatusSource` (the T3 hub, see below; empty until it is wired in `main`) |
| A message, edited message or removed message whose text starts with `merge` | Passes it to the handler registered for `sam.merge`, if any |
| A click on a link button (Åbn PR, Åbn tråd, Svar selv) | Nothing; Slack opens the link |
| A click on any other button | Passes it to the handler registered for its `action_id`; with none, an ephemeral line that the button is not active yet, and nothing else |

A handler (`registerAction(actionId, handler)`) gets exactly the `ApprovalEvent` that `verifyApproval` takes: user, app, workspace and channel id; for a message its ts, text, `edited` (`message_changed` and `message_deleted` count) and `fromBot` (a bot or an app wrote it, also under a person's user id); for a click its `action_id` and opaque value. No handler is registered yet: ENG-70 wires the merge button.

`postCard`, `updateCard` and `postInThread` post a `renderCard` card in the channel, update it in place, and post under it.

The ephemeral line is in `src/slack/texts.ts`, a proposal until Nicklas approves it.

## T3 connection (ENG-61, read only)

`src/t3-client/` holds the client (`createT3Client`, five tools on a fixed allow-list) and the transport behind it. `src/status/` holds what Sam builds on them.

- **`createHttpTransport({ url, token })`** is the `McpTransport` for the hub: MCP over Streamable HTTP, one session opened on first use and again once if the hub forgets it, the token only in the `Authorization` header, answers read as JSON or as an event stream, the client's abort signal honoured. A network failure or a 502, 503 or 504 is `T3UnreachableError`; any other failure is a fixed-text error. A redirect is an error, so the token never goes to another address. No error or log line holds the address, the token or what the hub said.
- **Read mode.** `createT3Client` needs a `mode`. In `read` the client refuses launch and send in code (`failure: "read-only"`, nothing sent), whatever the token allows. A list may be filtered by thread status (T3's statuses only).
- **`createLiveStatusSource`** fills the three groups from `t3_thread_list` (by status) and `t3_pending_request` (`list`): a waiting thread, or a running one with an open question, is in Venter på dig; starting, queued and running threads in Kører; completed threads with a pull request that finished since the previous status in Færdigt siden sidst (the first status looks back a day). Only a thread's title and its pull request reach a card; no message is read. A status looks at the newest 50 threads per status and asks for open questions on at most 20 of the waiting and running ones; more than that is cut, not an error. A hub that does not answer makes `read()` throw `HubUnavailableError`, because "nothing runs" would be a lie.
- **`createHubWatch`** asks the hub every minute (one thread listed). After ten minutes of silence it posts one Problem card ("Macen svarer ikke.") and edits it in place when the hub answers again; a hub that answers with an error is not silent. Five days before `SAM_T3_TOKEN_ENDS_AT` it posts one "Dit skridt" card, remembered in the event store so a restart does not post it twice. When the sign-in has ended it edits that card in place, or, when a restart came between, posts one new card that says so (also remembered).
- **`createLiveT3({ config, clock, log, store })`** builds all of it from the settings: `undefined` with neither `SAM_T3_MCP_URL` nor `SAM_T3_TOKEN` set, a `ConfigError` naming the missing one when only one is. Then `live.watch.start(adapter)` once Slack is connected, and `live.status` is the `StatusSource`.

The texts of the two new cards are in `src/status/texts.ts`, proposals until Nicklas approves them. The Problem card's own text is the renderer's.

Not proven here: the real route from t3-kc to the hub (needs the token and the tailnet grant, see the vault playbook `sam-slack-app`). `main.ts` does not call `createLiveT3` yet.

## Run

```sh
pnpm --filter ./apps/sam build
node apps/sam/dist/main.js <event-store-file>
```

`main` starts Sam with the process environment, connects to Slack and runs until SIGINT or SIGTERM; exit 1 with the reason when the settings, the store or the Slack connection are invalid.

## Tests

```sh
pnpm --filter ./apps/sam test
```

The fakes for the clock, Slack, GitHub and T3 live in `tests/support/` (`t3-hub.ts` answers the three read tools in the hub's own shapes; `mcp-http-server.ts` is a loopback server that speaks the HTTP side of MCP for the transport tests) (one folder, import from `tests/support/index.ts`). They record calls and hold no logic of a later ticket. The Slack tests feed recorded Socket Mode envelopes (`tests/slack/payloads/`, fake ids only) through the adapter and through Bolt's receiver.

## Not here

No GitHub connection, no real T3 call in the tests, no merge, start, stop or retry that acts (no handler is registered), no deploy, and no logic from the later Sam tickets. Nicklas creates the real Slack app and enters its tokens (vault playbook `sam-slack-app`).
