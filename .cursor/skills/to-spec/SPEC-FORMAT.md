# Spec format

The spec is what one effort set out to build, frozen when approved. Tickets are cut from it; the Engineer reads it cold. Use glossary words from `CONTEXT.md` throughout.

```markdown
# <Title>

Status: draft | approved by Nicklas <date> · Mode: kickoff | feature · Brief: <path> · Prototype: <link or n/a>

## Problem Statement
<from the collector's side, with the brief's evidence label: measured, inferred or guess>

## Solution
<what the collector sees and does, with product copy in Danish, quoted exactly>

## Success signal
<how we will know it works: a test that can pass, and what is measured later>

## User Stories
1. As a <actor>, I want <behaviour>, so that <benefit>
<numbered; only behaviour that changes; every edge the brief decided>

## Implementation Decisions
<modules and their interfaces, API contracts, schema changes, specific interactions; who decided each when it was not the agent>

## Testing Decisions
<what a good test checks here; the seams by number, highest first, existing ones preferred; prior art>

## Risks and one-way doors
<what is hard to undo (schema, notifications sent, public URLs) and the check that shows a problem early>

## Out of Scope
<from the brief's Out and Parked>

## Milestones
- Mode: kickoff | feature
1. <Name>: complete when <demoable result>. Demo: <one sentence of what is shown>.

## Further Notes
<copy that still needs Nicklas's approval; links>
```

## Milestones

A milestone is one staging increment: a handful of vertical slices that promote together. Kickoff mode organises the whole effort into milestones. Feature mode adds a milestone only when the feature is its own increment; otherwise it names the open milestone it joins.

## `issues/README.md`

```markdown
# <Title>: milestones

Spec: `../spec.md`. Milestones approved by Nicklas <date>.

## 1. <Name>

<what complete means>

| Ticket | Adds | Blocked by |
| --- | --- | --- |

Demo: <the demo line>
```

The table stays empty until `/to-tickets`.
