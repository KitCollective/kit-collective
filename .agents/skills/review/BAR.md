# The bar

Exactly four kinds of finding block a merge, each only with its proof. Everything else is a base problem or a remark.

| Blocks | Proof that counts |
| --- | --- |
| A required check or a test fails at the head | The check run, or the command and its output |
| A bug a user would hit | Steps or a test that shows the wrong result |
| An acceptance criterion or a clause of What to build is unmet | The criterion, and the missing or hollow evidence (a test that stays green when the behaviour breaks); a moved guarded path with no parity test that was red before the move |
| A trust rule is broken | The rule's source and the line: a file outside `write-scope:` without a reason that holds, a secret, a trust-root path changed without Nicklas, private material in the public repository |

## Not blocking

- **Base problem:** the base commit has it too, and no acceptance criterion names it; a gap a criterion names blocks even when the base has it. Show it on the base. One line; file it with `signal-up` if it is new.
- **Remark:** style, naming, structure, a simpler way. One line. A remark that keeps coming back is a proposal for a lint or CI check (`docs/agents/qualified-proposals.md`), not a blocker.

## Rounds

At most three. A round is a verdict from a review that finished; `incomplete` and a run without an answer are none. Round two and three read what changed since the last verdict's commit and the findings still open; a row already passed is not judged again unless the diff touched it. In those rounds only two things block: something in what changed, and an earlier blocking finding that is not fixed. Anything new in unchanged code, an unmet criterion first seen there included, is a remark. A third `fail` sets the ticket to `needs-decision` with the open findings under Notes.

## UI

When `apps/mobile/**`, Admin or a web screen changed, the evidence includes what the screen shows: screenshots, and a recording where interaction changed, viewable on the pull request or the ticket's private issue at the head under review, read against the ticket and `docs/design-system.md`. Evidence you would have to download from a run is missing evidence. A screen change without that evidence is an unmet criterion. A design rule broken on screen is a broken trust rule when the design system states it; a taste call is a remark.
