# Reuse this factory on a new repo

Copy these (generic):

- `factory.config.example.json` → `factory.config.json` (fill in)
- `WORKFLOW.md`
- `.agents/skills/` (entire tree, including `_shared/`)
- `.cursor/rules/orchestration.mdc` and `scope-signal-up.mdc`
- `docs/agents/`
- `AGENTS.md` / `CONTEXT.md` — copy and edit by hand, then fill product **Language** in `CONTEXT.md`
- `.claude/hooks/` (with `ratchets.json`) and the hook entries in `.claude/settings.json`
- `.cursor/rules/project.mdc`

Replace per product:

- `.agents/specialists/` — domain helpers (this is the specialization)
- `.cursor/rules/` that encode stack/import laws
- `CONTEXT.md` / PRD / architecture under `paths.specs`

There is no tracker to set up: specs and tickets are files (ADR-0079). The live runtime is Desktop `/issue-session`; the PI worker is archived (`docs/agents/pi-harness-archived.md`) and `docs/agents/automations.md` describes it for reference. Cursor Cloud Agents are not dispatch.
