---
name: to-spec
description: Turn the current conversation into a spec file under .scratch. Kickoff writes the spec and the milestones; feature writes the effort's spec. Each milestone records its demo. Use after grilling.
disable-model-invocation: true
---

# To spec

Load `factory.config.json` then `WORKFLOW.md`. Resolve names from [../_shared/factory.md](../_shared/factory.md).

This skill takes the current conversation context and codebase understanding and produces a spec. Do NOT interview the user — just synthesize what you already know.

## Process

1. Explore the repo to understand the current state of the codebase, if you haven't already. Use the project's domain glossary vocabulary throughout the spec, and respect any ADRs in the area you're touching.

2. Sketch out the seams at which you're going to test the feature. Use `/codebase-design` vocabulary (module, interface, seam, adapter). Existing seams should be preferred to new ones. Use the highest seam possible. If new seams are needed, propose them at the highest point you can. The fewer seams across the codebase, the better - the ideal number is one.

Check with the user that these seams match their expectations. Those seams become Testing Decisions — `/implement` and `/tdd` will not re-quiz them.

3. **Draft the spec and its milestones** with the template below. Give each milestone one sentence of **Demo**: what is shown when it is complete.

4. **One quiz.** Show the milestones with their demo lines and let the human approve, edit or drop. Re-draft and re-show until approved. The Holdout Scenario step is retired with the bb runtime (ADR-0079, `docs/agents/scenarios.md`): draft and push none. Never read the Holdout.

5. Write the approved files (Kickoff or Feature below). Next step is `/to-tickets`. This skill writes no ticket files and opens no PR.

The tracker is the repository (`docs/agents/issue-tracker.md`). `spec.md` may be saved while drafting; `issues/README.md` is written only after the quiz is approved.

Choose a **mode**. Ask if unclear.

### Kickoff

No spec exists for this effort (new product, or a new body of work). The spec must organize the **whole picture**, not one flat feature.

Write two files:

- `{paths.specs}/<effort>/spec.md` — the spec.
- `{paths.specs}/<effort>/issues/README.md` — the milestones: per milestone a name, what “complete” means, a table (ticket, what it adds, blocked by; empty until `/to-tickets`) and a demo line.

**Milestones** — each is a shippable increment, a **handful of vertical slices**, and the unit that later promotes `lanes.integration` → `lanes.staging`. Not tasks. Not “phase 1 / phase 2” as wishful labels.

**Done when:** both files exist, and every milestone says what “complete” means: demoable, ready to promote.

### Feature

A slice on an already specified product.

- Write `{paths.specs}/<effort>/spec.md` for the effort.
- Add a milestone to `issues/README.md` only if this feature is its own staging increment. If it belongs in an open milestone, attach there.

If unclear, ask which effort (and milestone) this belongs to.

<spec-template>

## Problem Statement

The problem that the user is facing, from the user's perspective.

## Solution

The solution to the problem, from the user's perspective.

## User Stories

A LONG, numbered list of user stories. Each user story should be in the format of:

1. As an <actor>, I want a <feature>, so that <benefit>

<user-story-example>
1. As a mobile bank customer, I want to see balance on my accounts, so that I can make better informed decisions about my spending
</user-story-example>

This list of user stories should be extremely extensive and cover all aspects of the feature.

## Implementation Decisions

A list of implementation decisions that were made. This can include:

- The modules that will be built/modified
- The interfaces of those modules that will be modified
- Technical clarifications from the developer
- Architectural decisions
- Schema changes
- API contracts
- Specific interactions

Do NOT include specific file paths or code snippets. They may end up being outdated very quickly.

Exception: if a prototype produced a snippet that encodes a decision more precisely than prose can (state machine, reducer, schema, type shape), inline it within the relevant decision and note briefly that it came from a prototype. Trim to the decision-rich parts — not a working demo, just the important bits.

## Testing Decisions

A list of testing decisions that were made. Include:

- A description of what makes a good test (only test external behavior, not implementation details)
- Which modules will be tested
- Which **seams** `/tdd` will use (highest public interface; prefer existing)
- Prior art for the tests (i.e. similar types of tests in the codebase)

## Out of Scope

A description of the things that are out of scope for this spec.

## Milestones

- **Mode:** kickoff | feature
- Each milestone is one staging increment — a handful of tickets, not the whole product:
  1. Milestone name — what “complete” means (demoable; ready to promote integration → staging) — `Demo: <one sentence>`

## Further Notes

Any further notes about the feature.

</spec-template>
