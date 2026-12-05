# 07 · Split the design lock by surface and component

Status: draft
Milestone: 1. Foundation
Blocked by: 01, 05
write-scope: docs/design-system.md, docs/design-system/**, docs/agents/**, scripts/**, apps/mobile/tests/**, apps/mobile/.maestro/**, .claude/**, AGENTS.md, .scratch/harness-v2/**, .scratch/triage/**
Stories: 6

## What to build

A ticket reads the part of the design lock it needs. The one large file becomes files by surface and component under `docs/design-system/`. `docs/design-system.md` stays as a short index saying what to read for what, so existing references still lead somewhere. No design text changes. Tests and the screenshot review read the design lock through one loader. Skills and rules say to read the index and then only the touched parts.

## Acceptance criteria

- [ ] Every line of the old document appears exactly once in the new files, apart from added titles and the index. Proof: a comparison script and its output.
- [ ] Every section name that resolves today still resolves. Names that already resolve to nothing are listed, and each is pointed at the section it means or reported.
- [ ] The index names the file for every surface and component. Proof: a test.
- [ ] For every flow in the section map, the screenshot review receives at least the design text it received before. Proof: a test comparing both.
- [ ] The theme tests read through the same loader and pass.
- [ ] The design checks for mobile and admin pass.
- [ ] Skills, rules and the document order in `AGENTS.md` point at the index and the folder, and tell a ticket to read only what it touches.
- [ ] The baseline command from ticket 01 shows the new load for a UI ticket in the pull request.

## Seams

The design loader; theme tests; the screenshot review's section excerpt; script tests.

## Notes

Risk: medium. Run when no open pull request edits the design lock. On 2026-12-05 none of the open ones did.

Needs you: nothing beyond merging.

Seen 2026-12-05: some section names asked for by slice flows match no heading the review can find, among them `Photo`, `Profil · Valgt · Sprog` and two fourth-level headings.

Many code comments name `docs/design-system.md` and a section. They are not rewritten; the index is what keeps them useful.
