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

A setting marked secret in the schema (the two Slack tokens) is redacted from every log line, from the errors start throws, and from every string Sam sends to Slack. The values are entered by Nicklas (vault playbook `sam-slack-app`), outside the repository.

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
| `/sam`, or a mention of Sam with the word status (not from a bot or an app) | Posts the status answer in the channel: Venter på dig, Kører, Færdigt siden sidst, from a `StatusSource` (empty until ENG-61) |
| A message, edited message or removed message whose text starts with `merge` | Passes it to the handler registered for `sam.merge`, if any |
| A click on a link button (Åbn PR, Åbn tråd, Svar selv) | Nothing; Slack opens the link |
| A click on any other button | Passes it to the handler registered for its `action_id`; with none, an ephemeral line that the button is not active yet, and nothing else |

A handler (`registerAction(actionId, handler)`) gets exactly the `ApprovalEvent` that `verifyApproval` takes: user, app, workspace and channel id; for a message its ts, text, `edited` (`message_changed` and `message_deleted` count) and `fromBot` (a bot or an app wrote it, also under a person's user id); for a click its `action_id` and opaque value. No handler is registered yet: ENG-70 wires the merge button.

`postCard`, `updateCard` and `postInThread` post a `renderCard` card in the channel, update it in place, and post under it.

The ephemeral line is in `src/slack/texts.ts`, a proposal until Nicklas approves it.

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

The fakes for the clock, Slack, GitHub and T3 live in `tests/support/` (one folder, import from `tests/support/index.ts`). They record calls and hold no logic of a later ticket. The Slack tests feed recorded Socket Mode envelopes (`tests/slack/payloads/`, fake ids only) through the adapter and through Bolt's receiver.

## Not here

No GitHub or T3 connection, no merge, start, stop or retry that acts (no handler is registered), no deploy, and no logic from the later Sam tickets. Nicklas creates the real Slack app and enters its tokens (vault playbook `sam-slack-app`).
