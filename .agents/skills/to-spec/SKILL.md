---
name: to-spec
description: Turn a confirmed brief into a spec with milestones, read cold before it is approved.
disable-model-invocation: true
argument-hint: The brief's path in kit-collective-private
---
Kind: Procedure
Starts: user
Reads: the brief, `CONTEXT.md`, `docs/adr/` in the area, the code the brief touches
You own: one approved spec per brief.

## Steps

1. **Read.** Read the brief in full. Done when every decision in it has an owner. A decision the spec needs that the brief lacks goes back to `grilling` for that branch: call the Skill tool with "grilling". Never write an answer Nicklas did not give.
2. **Ground.** Send one fresh subagent to map the code the brief touches: modules, the existing endpoints and tests nearest the change, and the seams. Done when it reports what exists and what can be reused.
3. **Seams.** Pick the highest seams where tests see the behaviour, existing ones first, with `codebase-design` vocabulary. Done when each user story has a seam.
4. **Draft.** Write the spec in [SPEC-FORMAT.md](SPEC-FORMAT.md) to `product/specs/<effort>/spec.md`. The next milestone is detailed; later ones are outlines. Done when every part is filled or `n/a: <reason>`.
5. **Cold read.** Give a fresh subagent only the spec and `CONTEXT.md`. It lists what it would have to guess. Fix each guess in the spec, or add it to the one question round. Done when its list is empty or every item is a question.
6. **One round.** Ask Nicklas in one AskUserQuestion call: the seams, the milestones with their demo lines, and any guess only he can settle. Recommendation first. Done when he approves or edits; re-draft and ask again until approved.
7. **Write.** Set the spec's Status to approved with the date, write `issues/README.md` with the milestones, add the spec to the index in `README.md` in `product/`, then commit and push. Done when pushed.

Private files are written in `kit-collective-private`, never in the public checkout. Until repo-boundary/01 gives one script, use its local clone on `main`: `git pull --rebase` before the commit.

## Done when

- pass: spec approved and pushed.
- blocked: a decision only Nicklas can make is missing from the brief; name it.

## Needs a yes

The seams and the milestones, in step 6. Enforced by nothing yet; the spec's Status line records the yes.

## Reply

Danish. The spec's path, what the cold read changed, the open items, and the next step: `/to-tickets` in a fresh session.

## Hard rules

- No ticket files and no pull request here.
- File paths and code snippets only where a prototype fixed a decision more precisely than prose.

## Tests

Should start: "/to-spec product/briefs/2026-12-05-open-many-for-bids.md", "skriv specifikationen". Should not start: "jeg har en idé", "del specifikationen op i opgaver".
Good run: one question round, and the cold read finds nothing to guess.
Bad run: a decision in the spec that is in neither the brief nor Nicklas's answers.
