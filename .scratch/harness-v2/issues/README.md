# Harness v2 milestones

Only the next milestone has tickets. Later milestones are outlines in [../spec.md](../spec.md).

## 1. Foundation

| Ticket | What it adds | Blocked by |
| --- | --- | --- |
| [00](00-guards-hold-on-windows.md) | The guards hold on Windows, in PowerShell too | none |
| [12](12-one-local-check.md) | One local command that matches CI | 00 |
| [01](01-context-baseline.md) | A measured baseline of what a ticket loads | none |
| [02](02-one-build-loop.md) | One build loop, `build`, and one review, `review` | none |
| [03](03-skills-live-in-agents.md) | Skills and specialists have one source in `.agents/`, linked into each harness | 02 |
| [04](04-hooks-live-in-claude.md) | Hooks live in `.claude/`, at the same strength, green on Windows | 00, 03 |
| [05](05-rules-reach-claude.md) | Rules reach Claude Code | 04 |
| [06](06-rules-name-their-enforcer.md) | Each ratcheted rule names what enforces it | 05 |
| [11](11-rules-choices-decisions.md) | Rules, choices and decisions are told apart | 06 |
| [13](13-sessions-do-not-collide.md) | Sessions cannot damage each other | 04, 12 |
| [07](07-design-lock-split.md) | The design lock is split by surface and component, with no text changed | 01, 05 |
| [08](08-design-lock-current-mobile.md) | The mobile design lock states current rules only | 07 |
| [09](09-design-lock-current-other.md) | The admin, e-mail and web design lock states current rules only | 08 |
| [10](10-glossary-and-context-budget.md) | A glossary that is only a glossary, and a budget that CI holds | 06, 09 |

Demo: on a Windows checkout a new Claude Code session lists the factory skills, a command a ratchet hook forbids is denied from `.claude/hooks/` with its reason in Bash and PowerShell, there is one build loop, and CI fails if the governing documents grow past the confirmed budget.

Not in this milestone: the remaining Cursor files (MCP configuration and environment file under `.cursor/`) and the new skill format.
