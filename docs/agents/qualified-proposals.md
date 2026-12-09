# Qualified proposals

When you see a **feature or optimisation** worth doing that is outside the current ticket, file a proposal. Qualify first: search `.scratch/` for a spec, ticket or triage file that already covers it.

A proposal goes to **Triage** and is never started until a human has shaped it.

## When to use

- You observed a concrete improvement while implementing.
- It is not required to close the current ticket, and expanding the pull request would be wrong.

## When not to use

- Bugs, debt, follow-ups: `docs/agents/signal-up.md`.
- Red CI or review feedback on the current pull request: fix it.
- Factory gates, ticket statuses or promotion policy: surface to Nicklas; do not file a proposal that widens how the factory judges agents.

## Create contract

One new file in the private repository's `tracker/triage/`, written as in `docs/agents/signal-up.md`; the public `.scratch/triage/issues/` takes no new file.

**Required**

- `Status: triage`
- `Kind: proposal`
- At most **one** proposal per implement run

**Forbidden**

- `Status: ready` or `Status: draft`

## Body shape

```markdown
# Short title

Status: triage
Kind: proposal
Origin: <effort>/NN
Serves or contradicts spec: <path>

## Idea
<what and why, two short paragraphs max>

## Suggested acceptance (optional)
- …
```
