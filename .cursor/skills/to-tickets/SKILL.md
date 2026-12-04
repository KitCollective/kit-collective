---
name: to-tickets
description: Break a spec into tracer-bullet ticket files under a **milestone** (the staging batch). Starts nothing. Use after /to-spec.
disable-model-invocation: true
---

# To tickets

Load `factory.config.json` then `WORKFLOW.md`. Resolve names from [../_shared/factory.md](../_shared/factory.md).

Break a plan, spec, or conversation into a set of **tickets** — tracer-bullet vertical slices, each declaring the tickets that **block** it.

## Process

### 1. Gather context

Work from whatever is already in the conversation context. If the user passes a reference (a spec path, a ticket `<effort>/NN`, a pull request) as an argument, read it in full: the file including `## Notes`, and for a pull request `gh pr view <n> --comments`.

### 2. Explore the codebase (optional)

If you have not already explored the codebase, do so to understand the current state of the code. Ticket titles and descriptions should use the project's domain glossary vocabulary, and respect ADRs in the area you're touching.

Look for opportunities to prefactor the code to make the implementation easier. "Make the change easy, then make the easy change."

### 3. Draft vertical slices

Break the work into **tracer bullet** tickets.

<vertical-slice-rules>

- Each slice cuts a narrow but COMPLETE path through every layer (schema, API, UI, tests) — vertical, NOT a horizontal slice of one layer
- A completed slice is demoable or verifiable on its own
- Each slice is sized to fit in a single fresh context window
- Any prefactoring should be done first

</vertical-slice-rules>

Give each ticket its **blocking edges** — the other tickets that must complete before it can start. A ticket with no blockers can start immediately.

**Wide refactors are the exception to vertical slicing.** A **wide refactor** is one mechanical change — rename a column, retype a shared symbol — whose **blast radius** fans across the whole codebase, so a single edit breaks thousands of call sites at once and no vertical slice can land green. Don't force it into a tracer bullet; sequence it as **expand–contract**. First expand: add the new form beside the old so nothing breaks. Then migrate the call sites over in batches sized by blast radius (per package, per directory), each batch its own ticket blocked by the expand, keeping CI green batch to batch because the old form still exists. Finally contract: delete the old form once no caller remains, in a ticket blocked by every migrate batch. When even the batches can't stay green alone, keep the sequence but let them share an integration branch that all block a final integrate-and-verify ticket — green is promised only there.

### 4. Quiz the user

Present the proposed breakdown as a numbered list. For each ticket, show:

- **Title**: short descriptive name
- **Milestone**: which staging increment this belongs to
- **Blocked by**: which other tickets (if any) must complete first
- **What it delivers**: the end-to-end behaviour this ticket makes work

Ask the user:

- Does the granularity feel right? (too coarse / too fine)
- Are the blocking edges correct — does each ticket only depend on tickets that genuinely gate it?
- Should any tickets be merged or split further?

Iterate until the user approves the breakdown.

### 5. Write the tickets

One file per ticket, `{paths.specs}/<effort>/issues/NN-slug.md`, in the format of `docs/agents/issue-tracker.md`, and a row per ticket under its milestone in `issues/README.md` with the milestone's demo line.

Every ticket:

- `Status: draft`, or `ready` for those Nicklas approved in the quiz: the quiz is the sign-off, and no other approval makes a ticket `ready`. Unshaped or deferred work stays `draft`.
- Exactly one **milestone**. A milestone is a handful of slices that promote to staging **together**. Do not dump the whole product into one milestone.
- `Blocked by`: ticket numbers in the same effort, `<effort>/NN`, or `none`.
- A `write-scope:` line with path globs. Include the ticket's own files (`{paths.specs}/<effort>/**`, `{paths.specs}/triage/**`). If the slice adds a required process env, include `.github/workflows/**`. If it touches `apps/mobile` with something a screen can show, include its slice flow under `apps/mobile/.maestro/slices/`. If it has UI, point the body at `docs/design-system.md`. If it has Nest/auth, point at the relevant `{paths.specs}/Architecture/tech-stack.md` section.
- **What to build ↔ AC:** every clause in What to build must have a matching acceptance-criterion checkbox. Implement and review treat the **whole ticket body** as spec — an orphan What to build sentence (e.g. national teams in the picker) is still in scope even if AC forgot it. Prefer making it an AC line at write time.
- Slices are vertical; the surfaces they touch are hints for `/implement` helpers, **not** a reason to split horizontally.

Writing a ticket starts nothing. Nicklas starts a session for named tickets.

Work the **frontier**: any ticket whose blockers are all `merged`. For a purely linear chain that means top to bottom.

Do NOT rewrite the spec or older tickets.

<ticket-template>

# NN · Title

Status: draft
Milestone: 1. Name
Blocked by: none
write-scope: apps/api/src/**, .scratch/<effort>/**, .scratch/triage/**
Stories: 1, 2

## What to build

The end-to-end behaviour this ticket makes work, from the user's perspective — not layer-by-layer implementation. Every sentence here must appear as an AC checkbox below.

## Acceptance criteria

- [ ] Criterion 1 (covers a What to build clause)
- [ ] Criterion 2

## Seams

The TDD seams from the spec that this ticket covers.

## Notes

</ticket-template>

Outside the `write-scope:` line, avoid specific file paths or code snippets — they go stale fast. Exception: if a prototype produced a snippet that encodes a decision more precisely than prose can (state machine, reducer, schema, type shape), inline it and note briefly that it came from a prototype. Trim to the decision-rich parts — not a working demo, just the important bits.
