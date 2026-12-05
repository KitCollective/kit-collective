---
name: grill
description: Take a loose idea through playback, objections and decisions to a brief the spec can be written from.
disable-model-invocation: true
---
Kind: Procedure
Starts: user
Reads: the private `product/` area
You own: one confirmed brief per idea.

## Steps

1. **Choose the tree.** Kickoff: a new body of work with no spec. Feature: one change to a specified product. Say which and why in one line. Done when Nicklas agrees.
2. **Grill.** Call the Skill tool with "grilling". Call the Skill tool with "domain-modeling". Done when grilling passes.
3. **Park.** Each parked or rejected idea goes to `product/ideas/parked/<slug>.md` or `product/ideas/rejected/<slug>.md` with the reason. Done when each has a file.
4. **Brief.** Write `product/briefs/<yyyy-mm-dd>-<slug>.md` in [BRIEF-FORMAT.md](BRIEF-FORMAT.md). Done when every part is filled or marked `n/a: <reason>`, and Nicklas confirms it.

Private files are written in `kit-collective-private`, never in the public checkout. Until repo-boundary/01 gives one script, use its local clone, committed and pushed on `main`.

## Done when

- pass: brief confirmed and pushed.
- blocked: a decision of Nicklas's is still open; name it.

## Needs a yes

The playback, each objection, each of Nicklas's decisions, the brief. Enforced by nothing yet.

## Reply

The brief's path, the verdict, and the next step: `/to-spec` in a fresh session, or `prototype` first.

## Tests

Good run: brief exists and to-spec could start without this conversation.
Bad run: a decision in the brief that Nicklas never answered.
