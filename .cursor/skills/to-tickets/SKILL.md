---
name: to-tickets
description: Cut the next milestone of an approved spec into tickets an Engineer can start without asking.
disable-model-invocation: true
argument-hint: The spec's path in kit-collective-private
---
Kind: Procedure
Starts: user
Reads: the spec and its `issues/README.md`, `CONTEXT.md`, the code at the spec's seams
You own: the next milestone's tickets, approved or left as draft.

## Steps

1. **Read.** Read the spec and the milestones. Pick the next milestone without tickets. Done when you can say its demo line. A requirement that is not in the spec goes to `grilling`, then into the spec, then into tickets: never straight into a ticket.
2. **Slice.** Draft tracer-bullet tickets: each a narrow, complete path through every layer it needs, demoable or verifiable alone, small enough for one fresh context. Prefactoring comes first. A wide refactor is sequenced as expand, migrate in batches, contract. Done when every user story of the milestone sits in exactly one ticket.
3. **Write drafts.** Write each ticket in [TICKET-FORMAT.md](TICKET-FORMAT.md) as `NN-slug.md` in the spec's `issues/` folder, with `Status: draft`. Done when every What to build clause has an acceptance criterion and every criterion names its proof.
4. **Cold read.** For each ticket, a fresh subagent gets only that ticket and the spec, and names the first question it would ask before starting. Fix the ticket. Done when no subagent has a question the files could answer.
5. **Quiz.** Send the breakdown as text: how many tickets stop for Nicklas and why, then per ticket the title, what it delivers, blocked by, risk and needs you. At most eight per group; a second group waits for the first answer. Then ask in one AskUserQuestion call: is the granularity right, and which tickets become `ready`. Done when he answers.
6. **Write.** Set `Status: ready` only on the tickets Nicklas approved. Fill the milestone table in `issues/README.md`. Update the spec's line in the index in `README.md` in `product/`. Commit and push. Done when pushed.

Tickets are files next to their spec until repo-boundary/13 moves open tickets to GitHub Issues in `kit-collective-private`. Write them in its local clone on `main`, never in the public checkout.

## Done when

- pass: tickets pushed, the approved ones `ready`.
- blocked: the spec lacks something only Nicklas can add; name it.

## Needs a yes

Which tickets become `ready`, in step 5. Enforced by nothing yet; only this quiz sets `ready`.

## Reply

Danish. The table of tickets with blocked by, which can run in parallel, what each needs from Nicklas, and the next step: `/engineer <first ticket>`.

## Hard rules

- Only the next milestone. Later milestones stay outlines.
- Never rewrite the spec or an older ticket.

## Tests

Should start: "/to-tickets product/specs/open-many-for-bids/spec.md", "del specifikationen op i opgaver". Should not start: "skriv specifikationen", "byg opgave 01".
Good run: a fresh Engineer starts ticket 01 and asks nothing.
Bad run: a ticket `ready` that Nicklas never approved, or a criterion with no proof.
