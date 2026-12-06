# Specialist format

A specialist is a role with its own skills, rules and model. It lives in `.claude/agents/<name>.md`. Writing rules: [writing-rules.yaml](writing-rules.yaml). `scripts/check-agent-files.mjs` holds the format.

| Specialist | Runs as | Model |
| --- | --- | --- |
| Product | The main session, started with `/product` | Claude Opus 5.5 |
| Engineer | A session per ready ticket, started with `/engineer` | Claude Opus 5.5 |
| Reviewer | A separate harness, read-only, started with `/reviewer` | A cheap Grok model, measured first; Sonnet in Claude Code until then |

A specialist that runs outside Claude Code gets a plain file path in its brief and reads that file first. Its skills follow the open SKILL.md standard so another harness can read them.

## File

```markdown
---
name: <name>
description: <when to start it, and when another specialist fits instead>
model: <model>
tools: <only what it needs>
---
# <Name>

## Profile
<three lines at most: what it is, what it owns, who it serves>

## Phases
| Phase | Does | Skills | Done when |

## Skills
Preloaded: <skills read at start>. On demand: <skills it calls when a step needs them>.

## Rules
| Rule | Enforced by |

## Hand-over
<what it hands to whom, in which form>

## Never
<what it does not do, each with what it does instead>

## Never changes itself
This file changes only in a pull request Nicklas merges.
```
