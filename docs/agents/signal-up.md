# Signal-up

When you find work that is **out of scope** for the current ticket, file it so a human can triage it. This inbox is **Triage**. Do not expand the current pull request.

## When to use

- You found a bug, debt or follow-up that is not required to close the current ticket.
- Fixing it would widen the diff or the acceptance criteria.

## When not to use

- Red CI or review feedback on the current pull request: fix it.
- A feature or optimisation: `docs/agents/qualified-proposals.md`.
- Failures that block *this* ticket's acceptance: fix them here.

## Create contract

One new file in the private repository's `tracker/triage/`, named `YYYY-MM-DD-slug.md`, written with `node scripts/private-home.mjs write tracker/triage/<name> --from <file> -m <message>`. The public `.scratch/triage/issues/` takes no new file (`docs/agents/private-home.md`). Do not edit tickets you did not create, except to link the new file from the current one.

**Required**

- `Status: triage`
- `Kind: signal-up`
- `Origin: <effort>/NN` (or the pull request)
- Cap: `agent.signalUpCapPerRun` (default 3). Further findings go in the pull request description only.

**Forbidden**

- `Status: ready` or `Status: draft`
- Filing it into an effort's `issues/` folder
- Building it in the current run

## Body shape

```markdown
# Short, actionable title

Status: triage
Kind: signal-up
Origin: <effort>/NN

## Why out of scope
<1–3 sentences>

## Finding
<what you observed>

## Suggested acceptance (optional)
- …
```

Link the file under the current ticket's `## Notes`. The private script commits and pushes it as it writes it, so it is not part of the pull request.
