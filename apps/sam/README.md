# @kit/sam

Sam is the Coordinator (see `CONTEXT.md`). This package is its base: the settings, the event store and the test fakes the later Sam tickets build on (sam-01). It connects to nothing yet.

## Settings

Read from the environment at start; the values never live in git. A missing or invalid setting stops Sam at start with one message that lists every problem by variable name and rule. The message never repeats a value.

| Variable | Meaning | Rule |
| --- | --- | --- |
| `SAM_SLACK_CHANNEL_ID` | The Slack channel Sam works in | Required. A Slack channel id: `C` or `G`, then 8 or more capital letters or digits |
| `SAM_SLACK_APP_ID` | The Slack app whose events and clicks count | Required. A Slack app id: `A`, then 8 or more capital letters or digits |
| `SAM_SLACK_TEAM_ID` | The Slack workspace Sam works in | Required. A Slack workspace id: `T` or `E`, then 8 or more capital letters or digits |
| `SAM_APPROVER_USER_ID` | The one Slack user whose approval counts | Required. A Slack user id: `U` or `W`, then 8 or more capital letters or digits |
| `SAM_MACHINES` | The machines runs may use, with how many runs each holds | Required. `name:capacity` pairs separated by commas, e.g. `harness:3,mac:1`. A name is lower case letters, digits or dashes; a capacity is a positive whole number; each name once |
| `SAM_WRITE_SCOPE_SOURCE` | Where a run's `write-scope:` globs are read from | Required. `ticket` or `pull-request` |
| `SAM_ENABLED` | The switch | `true` or `false`. Unset is `false` |

A setting marked secret in the schema (none yet; the tokens arrive with the Slack, GitHub and T3 tickets) is redacted from every log line and from the errors start throws.

## Event store

One SQLite file through Node's built-in `node:sqlite` (Node 22.13 or later, no flag, no native dependency). Migrations are forward only, counted in `PRAGMA user_version`, and run at every start; a file from a newer Sam is refused. `processed_event` is keyed by event id, so a repeated GitHub delivery or Slack click is handled once (`recordEvent` returns `false` for a repeat). `approval_id` holds the opaque ids Sam issued for merge buttons; an id is spent with one conditional update, so it works once, also across a restart.

## Approval

`createApprovalVerifier({ settings, agentUserIds, store, clock })` answers one question (sam-05): is this Slack message or click Nicklas's merge approval? `verifyApproval(event, pending)` returns `{ approved: true, via, pullRequest: { repo, number, headSha } }` or `{ approved: false, reason, detail }`. It makes no Slack or GitHub call and does nothing to a pull request; the caller acts on the answer. Sam approves only on the approver's own explicit command, never by itself, so every check fails closed. Details in [`src/approval/README.md`](src/approval/README.md).

## Run

```sh
pnpm --filter ./apps/sam build
node apps/sam/dist/main.js <event-store-file>
```

`main` starts Sam with the process environment and stops; exit 1 with the reason when the settings or the store are invalid.

## Tests

```sh
pnpm --filter ./apps/sam test
```

The fakes for the clock, Slack, GitHub and T3 live in `tests/support/` (one folder, import from `tests/support/index.ts`). They record calls and hold no logic of a later ticket.

## Not here

No Slack, GitHub or T3 connection, no server or listener, no deploy, no key or login, and no logic from the later Sam tickets.
