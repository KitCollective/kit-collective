# Skill format

Every new or rewritten skill under `.claude/skills/` has this shape. Writing rules live in [writing-rules.yaml](writing-rules.yaml); cite them by id. `scripts/check-agent-files.mjs` holds the format for every SKILL.md with a `Kind:` line.

## Folder

```text
.claude/skills/<name>/
  SKILL.md        the steps, at most 80 lines
  <TOPIC>.md      reference read only when a step points at it (uppercase name)
  <topic>.yaml    structured reference: angles, rubrics, checklists, formats
  scripts/        anything that can run instead of being described
```

Inline what every branch of the skill needs. Push behind a pointer what only some branches reach (W6). A pointer names the file and the condition: "When the idea is a redesign, read `VARIANTS.md`."

## Invocation

| Kind of start | Frontmatter | Description |
| --- | --- | --- |
| `user`: only Nicklas types it | `disable-model-invocation: true` | One line for a human. No trigger list. |
| `model`: the agent or another skill reaches it | no flag | `Use when <trigger>. Not for <neighbour case>; use <other skill>.` One trigger per branch (W5). |

A user-started skill may call model-started skills, never another user-started one. Call a skill with the literal sentence `Call the Skill tool with "<name>".`

## SKILL.md

```markdown
---
name: <name>
description: <see Invocation>
---
Kind: Procedure | Principle | Setup
Starts: user | model | workflow
Reads: <files and records, at most two relations deep>
You own: <one sentence>

## Steps
1. <imperative step>. Done when <checkable result>.

## Done when
pass | fail | not verified | blocked, each with what it means here.

## Needs a yes
<what stops for Nicklas>. Enforced by <hook, gate or check>, or "nothing yet".

## Reply
<exactly what is handed back, in which order>

## Hard rules
<only guardrails that cannot be phrased as a step>

## Tests
Should start: <two phrasings>. Should not start: <two phrasings>.
Good run: <one line>. Bad run: <one line>.
```

A Principle skill keeps only Kind, the rule, its trigger and one test. It has no Steps.
