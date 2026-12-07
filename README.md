# KitCollective

Nordic football-shirt collector product, plus the agent factory that builds it.

Product truth: `.scratch/Business/PRD.md`  
Stack lock: `.scratch/Architecture/tech-stack.md`  
Control plane: [`WORKFLOW.md`](./WORKFLOW.md) + [`factory.config.json`](./factory.config.json)

## Factory

Specs and tickets are files under `.scratch/`; Linear is not used (ADR-0079, `docs/agents/issue-tracker.md`). Config is `factory.config.json` (copy `factory.config.example.json` on a new repo). See `docs/agents/template.md`.

`/grill-with-docs` → `/to-spec` → `/to-tickets` → Nicklas approves tickets and starts a session → pull request → review → Nicklas merges. `/signal-up` files a leftover with `Status: triage` under `.scratch/triage/issues/`.

Working skills: `.agents/skills/` (Expo/EAS vendor pack: `.agents/skills/expo/`). Domain helpers: `.agents/specialists/`.

## Starting work

Nothing dispatches by itself. A ticket may start when Nicklas names it, it is `ready` and every ticket blocking it is `merged`.

## Lanes

`lanes.integration` → `lanes.staging` → `lanes.production`. A ticket's pull request merges into the integration lane only, and Nicklas merges it.
