# Cards

`renderCard(type, fields)` turns run and pull request facts into the part of a Slack `chat.postMessage` payload that a card is: `{ text, blocks }` (sam-04). It is a pure function: no I/O, clock or environment. It posts nothing and handles no click; the caller does both.

```ts
renderCard("running", { entries: [{ id: "q7m2x9k4w8z1r5t3y6p0b2c8", pullRequest: { repo: "KitCollective/kit-collective", number: 4711, title: "Rename the catalog label" } }] });
// { text: "Kører: 1", blocks: [header "Kører", section "#4711 Rename the catalog label", actions [Stop]] }
```

Not exported from the package index yet; the caller ticket wires that.

## Card types

| Type | Heading | Per entry | Buttons |
| --- | --- | --- | --- |
| `needs-you` | Venter på dig | a kind line and the pull request | `merge`: Merge &lt;n&gt;, Åbn PR, Vent. `decision`: one per option (at most three, the first is the recommended one), then Svar selv; more than three options shows only Svar selv. `your-step`: Gjort. `outside-run`: Åbn PR only, never a merge button |
| `running` | Kører | the pull request | Stop |
| `done-since-last` | Færdigt siden sidst | the pull request | none |
| `problem` | Problem | `stuck`: the stuck run. `mac-not-answering` and `notice`: a fixed message | `stuck`: Prøv igen, Stop, Åbn tråd. The other two: none |

The four types, the spec's card kinds (Decision, Merge, Your step, Stuck) and the Mac message map as above: `needs-you` holds Decision, Merge and Your step, `problem` holds Stuck and the Mac message.

A list card (`needs-you`, `running`, `done-since-last`) with no entries is `null`: nothing waiting means no card. A `problem` card always renders.

## Fields, and why each exists

| Field | Why |
| --- | --- |
| `id` | The caller's opaque token for the entry (a random value it maps back to the run). It goes into each button's `value`, so a click names the entry without saying what it is. Every entry with an acting button has one; `outside-run` and `done-since-last` entries have none because they act on nothing |
| `pullRequest.repo`, `.number` | The pull request link, `https://github.com/<repo>/pull/<n>`, and the `#<n>` on the card |
| `pullRequest.title` | What the card shows next to the number. Outside text, see below |
| `pullRequest` left out | A run with no pull request yet: the card shows fixed text instead |
| `options` | A decision's options, the recommended one first |
| `threadUrl` | Where Svar selv and Åbn tråd lead: the decision's or the run's thread |
| `kind`, `problem` | Which entry or problem it is; it picks the buttons and the fixed text |

The fields are a discriminated union on `type`, so `renderCard("running", fields)` only accepts running fields, and `renderCard("problem", …)` is typed as never `null`.

## Buttons say nothing about the run

`action_id` is a verb from a fixed list: `sam.merge`, `sam.open`, `sam.wait`, `sam.done`, `sam.answer-self`, `sam.choose.1` to `sam.choose.3`, `sam.retry`, `sam.stop`, `sam.open-thread`. `value` is the caller's opaque id. `block_id` is the entry's position (`entry-1`, `entry-1-actions`, `more`, `problem`, `problem-actions`). Slack requires an `action_id` to be unique within its block, so each entry has its own actions block, and a decision's options are numbered.

An opaque id must be 20 to 64 lower case letters or digits (for example `randomBytes(16).toString("hex")`), so it cannot spell a ticket id (`ENG-123`) or a Slack user id (`U012ABCDE`).

## Outside text

A pull request title and a decision option come from outside. They are only ever put in `plain_text` objects with `emoji: false`, which Slack shows as written: `<!channel>`, `<@U…>`, links and `*formatting*` stay inert. No card uses `mrkdwn`. Control and direction-override characters become a space. A title is cut with an ellipsis at 150 characters, an option at Slack's 75 for button text. The notification `text` is built from fixed words and a count, never from a title.

## Slack's limits

A list card shows at most ten entries, then a line "Og N mere.", so it stays at 22 blocks or fewer whatever the input; the renderer never throws for size. `tests/cards/slack-limits.test.ts` restates Slack's limits from its documentation (not from this code) and checks every card, also with 200 entries and 10,000-character titles.

## Errors

Input the renderer will not use throws `CardInputError`, with `field` (for example `entries[3].pullRequest.repo`) and the rule. It never repeats the value. That is: an id outside the opaque shape, a repo that is not a GitHub `owner/repo`, a number that is not a whole number from 1, a title or option that is not text, and a thread link that is not `https:` or is longer than 3000. Entries past the ten shown are checked too.

## Texts

Every Danish word is in `texts.ts`. Only the three headings Venter på dig, Kører and Færdigt siden sidst are approved (spec headings); every other text is marked `PROPOSAL` until Nicklas approves it.

## Tests

`tests/cards/`: the behaviour per type (`render-card.test.ts`), the limits, inert outside text and ids (`slack-limits.test.ts`), the errors (`invalid-input.test.ts`) and one committed snapshot per type (`snapshots/*.json`, from `snapshots.test.ts`). Paste a snapshot's `blocks` into Slack's Block Kit Builder to see the card.
