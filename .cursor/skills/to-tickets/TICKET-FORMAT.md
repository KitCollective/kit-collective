# Ticket format

A ticket is what the Engineer builds and the Reviewer judges. The whole body is the spec for that work: a clause in What to build without a criterion is still in scope, so give every clause one.

```markdown
# NN · <Title>

Status: draft
Milestone: <n>. <Name>
Blocked by: none | NN, NN | <effort>/NN
write-scope: <path globs>
Stories: <numbers from the spec>
Risk: low | medium | high. <why, in one line>

## What to build

<the behaviour this ticket makes work, from the user's side; product copy in Danish, quoted exactly>

## Acceptance criteria

- [ ] <criterion>. Proof: <the test through which seam, or the command, or the evidence a screen needs>

## Seams

<the spec's seams this ticket uses, by number>

## Needs you

<what stops for Nicklas: copy or a layout to approve, a decision; or "nothing beyond merging">

## Notes
```

## Fields

- **Blocked by:** only tickets that truly gate this one. A ticket with no blockers can start at once.
- **write-scope:** globs for every file the work changes, including the test registry, the docs the change makes false, and the ticket's own folder in `kit-collective-private`. A screen change adds its Device flow under `apps/mobile/.maestro/slices/`. A new required process env adds `.github/workflows/**`.
- **Risk:** high when it touches the trust root, a migration, money, notifications sent to others, or what blocks a merge.
- **UI:** point What to build at `docs/design-system.md`; a gap is flagged, not invented.

Avoid file paths and code outside `write-scope:`, except a prototype snippet that fixes a decision.
