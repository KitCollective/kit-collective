# Approval

`verifyApproval(event, pending)` decides whether a Slack message or a button click is Nicklas's merge approval (sam-05). Sam may approve only on the approver's own explicit command, never by itself. Nothing here calls Slack or GitHub, merges, or knows a real approver identity: the caller normalises the Slack payload into an `ApprovalEvent`, reads the pending pull requests from GitHub, and acts on the answer.

```ts
const verifier = createApprovalVerifier({ settings, agentUserIds: [samBotUserId], store, clock });
const id = verifier.issueApprovalId({ repo, number, headSha }); // goes into the merge button's value
verifier.verifyApproval(event, pending); // { approved: true, via: "click", pullRequest } or { approved: false, reason, detail }
```

## What approves

Every one of these holds, or the event is refused with a reason (`REFUSAL_REASONS`):

| For | Rule |
| --- | --- |
| Both | The sender is the configured approver (`SAM_APPROVER_USER_ID`) and is not one of `agentUserIds`. The app, workspace and channel match `SAM_SLACK_APP_ID`, `SAM_SLACK_TEAM_ID` and `SAM_SLACK_CHANNEL_ID`. The pull request needs attention (`needsAttention`); a pull request that does not is never approved here |
| A message | Not edited, not from a bot, and the text is exactly `^merge (\d+)$`: one space, a number without a leading zero, no other character. The number is one pending pull request (two repositories with that number is refused, never guessed) |
| A click | The `action_id` is `sam.merge`, and the value is an opaque id Sam issued: not spent, younger than one hour, and its stored head SHA equals the pull request's head now. The id names its own repository and number |

## One chance

An id is spent with one conditional update (`useApprovalId`) before any other check after identity, so a click is one chance whatever the answer: expired, a changed head, a pull request no longer pending. A refused id never comes back, also when the head returns to the old sha. A click from the wrong user, app, workspace or channel does not spend it. A new head needs a new id, and so a new card.

A message that is the approver's own well-formed `merge <n>` counts once too, whatever comes of it (`slack-message:<channel>:<ts>` in `processed_event`), so a replay or a read of the channel history never approves later what was refused or already used. Nicklas writes it again.

The store is the sam-01 SQLite file, so a used id and a handled message stay used after a restart.

## Approver and agent identity

The approver must not be an agent identity: `createApprovalVerifier` throws `ApprovalSetupError` when `approverUserId` is in `agentUserIds`, and an event from an identity in that list, or from a bot, is refused as `agent-sender`. Passing the real list waits for the agent identity (harness-v2/44); until then the caller passes what it knows.

## Not here

No Slack or GitHub call, no merge, no wiring to a listener, no real approver identity, no card posting. Slack's payload is normalised by the caller; anything that is not a well-formed event is refused as `malformed-event`.
