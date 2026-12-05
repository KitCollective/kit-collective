# Factory config (load first)

Every harness skill starts here.

1. Read `factory.config.json` at the repo root. That file is the only product-specific input. A new project copies `factory.config.example.json` → `factory.config.json` and fills it in.
2. Read `WORKFLOW.md` for the control-plane prompt (generic).
3. Specs and tickets are local files (ADR-0079); the contract is `docs/agents/issue-tracker.md`. Linear is not used. A ticket is referred to as `<effort>/NN`, its `Status:` line says who acts, nothing dispatches by itself and Nicklas merges. The `states`, `labels`, `dispatch` and `linear` keys in the config are read by archived scripts only; the `tracker` key applies.
4. Role subagents live in `paths.helpers` (default `.agents/specialists/`). v1 roles: Frontend, Backend, DevOps. Spawn by matching the slice to each Role’s YAML `description`. Skip `planner`, `lead`, `checker`, `release`, and files whose description says they are a deprecated alias. Expo, Nest, and design-system load as Area skills on demand — not as agent ids. Roles never own tickets.

Working skills are `.agents/skills/` — self-contained (Matt’s loop plus this factory). Do not recreate `.agents/`.

Vendored Expo/EAS skills live under `.agents/skills/expo/`. They are not factory skills. The Expo **Area skill** loads `expo-overview` first, then the matching leaf. Product docs (`CONTEXT.md`, ADRs, `docs/design-system.md`, this Role layer) win on conflict.

Resolve names from config, not from memory:

| Need | Config path |
| --- | --- |
| Tracker | `tracker` (see `docs/agents/issue-tracker.md`) |
| Approver | `approver` |
| Integration branch | `lanes.integration` |
| Signal-up cap | `agent.signalUpCapPerRun` |
| Spec folder | `paths.specs` |
