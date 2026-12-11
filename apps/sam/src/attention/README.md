# Attention rule

`needsAttention(pr)` says whether a pull request waits for Nicklas's `merge <n>` (sam-03). It is a pure function: the caller reads every fact itself and passes it in; nothing here does I/O, reads the clock or the environment. It merges, approves and changes nothing.

```ts
needsAttention({
  changedPaths: ["apps/api/src/billing/plan.ts"], // rename sources included
  ticketRisk: "low",
});
// { attention: true, reasons: [{ trigger: "money", phrase: "money", detail: "apps/api/src/billing/plan.ts" }] }
```

## Facts

| Fact | Required | Used for |
| --- | --- | --- |
| `changedPaths` | yes | the path triggers; a renamed file counts under its old and its new path, so pass both |
| `ticketRisk` | no, but missing is attention | the Risk rule: only `low` and `normal` are not attention |
| `labels` | no | `needs-nicklas` is "anything Nicklas flags" |
| `ticketStatus` | no | `needs-decision` |
| `reviewRounds` | no | more than three |
| `number` | no | #676 |
| `description` | no | a `## Decided by Nicklas` heading outside fenced code and HTML comments |

A fact left out is a fact the caller does not have; it raises no trigger by itself. The Risk is the exception, because `WORKFLOW.md` says a missing Risk line is attention.

## Answer

`{ attention, reasons }`. `attention` is true when there is at least one reason. Each reason names its trigger (`trigger`), the documented wording of it (`phrase`) and what matched (`detail`: the path or the fact). Reasons are exhaustive and in a stable order: the triggers in the order `WORKFLOW.md` lists them, each with its paths in input order (a path spelled twice, even in different letter case, once), then `risk`, then `doubt`.

## Where the list comes from

`triggers.ts` carries each trigger with the phrase exactly as the list in `WORKFLOW.md` (`## Run, review and merge`) words it. `tests/attention/docs-drift.test.ts` reads `WORKFLOW.md` and fails when the two lists differ in either direction: a trigger added, removed or reworded on either side. It also checks that the Risk rule, the accepted Risk values, the no-trigger rule and the doubt rule are worded in `WORKFLOW.md` as the code carries them.

The path half covers what `scripts/lib/review-risk.mjs` (`HIGH_RISK_PATTERNS`) and `.github/CODEOWNERS` list. `tests/attention/path-sources.test.ts` builds its paths from those two files and from every file in the repository, and fails when `highRiskFiles` calls a path high risk that this function lets through. It also checks the `## Decided by Nicklas` reading against `readDecided` and the round limit against `MAX_ROUNDS`. For the categories `WORKFLOW.md` names (auth, secrets and env; data, deletion, privacy and legal; money), the paths follow the tables of ADR-0087, which is the repository's most precise map of those categories. A second net matches words in file and folder names (`billing`, `consent`, `deploy` and so on), outside tests and the no-trigger areas. Being stricter than the scripts is allowed; being looser is a failing test.

Paths are judged relative to the repository root after trimming, turning `\` into `/`, dropping `./`, empty segments and `..` (a `..` above the root is doubt), and in lower case, so no spelling slips past a pattern.

## No trigger

Hooks, agent files, ADRs and docs are no trigger (`WORKFLOW.md`, ADR-0090): `.agents/`, `.claude/`, `.cursor/`, `.grok/`, `.githooks/`, `.scratch/`, `docs/` and Markdown files, except inside the user-facing folders below, where a Markdown file other than a README is still copy. Two exceptions are named by a documented trigger: `WORKFLOW.md` is the gate ("this file"), and the design lock (`docs/design-system.md`, `DESIGN.md`) is design. `.cursor/rules/secrets.mdc` is an agent file and so no trigger, although its name says secrets.

## User-facing copy and design

Every file except tests and READMEs under `apps/mobile/`, `apps/web/`, `apps/api/src/notify/` and `apps/api/assets/email/` (the app, the site and the mail), plus the design lock. From a path alone nobody can tell whether a file in those folders changes what a user sees, so all of them count.

## When in doubt, yes

Only an accepted Risk (`low` or `normal`) with no trigger and no doubt gives no. Doubt is a reason with `trigger: "doubt"`, given exactly when:

- the facts are not an object, `changedPaths` is not a list or is empty, or a path is not text, is empty, holds a control character (U+0000 to U+001F, U+007F to U+009F), is an absolute path (a drive letter or a UNC path) or climbs above the root;
- a path outside the known user-facing folders, the no-trigger areas and tests may put words or pixels in front of a user: markup, styles, images, fonts, video, a `locales`/`i18n` folder or a `*copy.ts` file (for example `apps/admin/src/pages/ClubAliases.tsx`);
- a given `ticketStatus` is not one of the tracker's statuses, `reviewRounds` or `number` is not a whole number from zero up, `labels` is not a list of text, or `description` is not text.

A Risk that is missing, `high` or anything else is not doubt but the Risk rule itself (`trigger: "risk"`).

A `## Decided by Nicklas` heading counts in any letter case and spacing, and with nothing under it: stricter than the enqueue decision, which needs the exact heading and a non-empty section. Only the current description is read, so an item that was already there counts the same as one added or changed.
