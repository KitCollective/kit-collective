# The budget of a high-risk review

A review of a high-risk change ends in a verdict, not in an open-ended search. Read this before step 1 when the change is high risk.

## High risk

High risk is the list in ADR-0084 point 4: the trust root (hooks, harness settings, CI, the merge gate, the stack script, factory config), sign-in, payments, personal data, schema changes, migrations, data deletion, secrets and infrastructure. Take the stricter of what the ticket declares and what the diff's paths show. A change you cannot classify is high risk.

## The budget

About **45 minutes of working time**, counted from the first message of your thread. The brief states it; it holds when the brief does not. The verdict states the elapsed minutes in its first line.

| Minute | Do |
| --- | --- |
| 0 | Note the start time. Steps 1 to 4: evidence for every criterion before you probe any one of them deeper |
| until 35 | Steps 5 and 6, criteria not yet verified first |
| 35 | Start nothing new. Finish what runs, then write the verdict |
| 45 | The verdict is posted |

## Sweeps, one at a time

A sweep is a long run: a comparison of many commands through a hook, a matrix of inputs, a full suite run again.

1. **Measure.** Time one single command of the sweep first. Done when you have its seconds.
2. **Size.** Commands × measured seconds must fit in a third of the budget that is left. Cut the list to the commands that bear on a criterion until it fits. Done when the sweep has a command count written down before it starts.
3. **Run alone.** One sweep at a time, in the foreground, with that count as its bound. Never two side by side: they slow each other and both miss. Done when it ended, or hit its bound and the rest is `not verified`.

Stop only processes you started, by their id, never by name: other sessions share this machine (harness-v2/48).

## When the budget runs out

At minute 35 post what you have. Under Criteria, for each criterion not verified, write three things: what is not verified, the command that would verify it, and what its result would have shown (which result means met, which means unmet).

- A blocking finding gives `fail`, whatever is left unverified.
- Otherwise, a criterion not verified gives `incomplete`, never `pass`.

`incomplete` is not one of the three rounds. The next Reviewer thread reviews the same head and covers only the criteria the `incomplete` verdict lists; the first thread's verified results stand and are not run again. A new head is a new round as usual. A ticket's second `incomplete` sets it to `needs-decision`, with the criteria still unverified under `## Notes`.
