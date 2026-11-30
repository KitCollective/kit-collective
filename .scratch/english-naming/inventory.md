# English naming: inventory and rename plan

Status: **awaiting approval** for the renames. No code is renamed. Measured on `origin/development` at `e84b5607` (2026-11-28); the counts, the PR numbers and the route list are from that day, so measure again before a rename PR. Steps 1 and 2 of the order are done with ADR-0070.

Rule being applied: code and code-related definitions are English. Danish text a user sees (app, mails) is product copy and stays, also when quoted in docs, tests and Maestro assertions.

## What is already English (no work, no migration)

- DB tables, columns and enum values. Only SQL comments mention `Bud`; applied migrations are left untouched.
- API paths and contract field names, except the admin `stamdata` endpoint and its types.
- Stored client keys (`kit.session`, `kit.admin.session`, `capture_camera_active_session`).
- testIDs.
- Regression and slice flow file names.

## Glossary: domain terms

Counts are matches on that spelling. "Docs" is `CONTEXT.md` + design system + ADRs + `AGENTS.md` / `WORKFLOW.md` / `docs/agents`. "Code" is `apps`, `packages`, `scripts` and **includes quoted UI copy**, which stays.

| Danish | Proposed English | Docs | Code | Note |
| --- | --- | --- | --- | --- |
| Samling | Collection | 88 | 103 | code already says `collection` |
| Søg | Search | 64 | 129 | code already says `search` |
| Bud | Bid | 112 | 568 | DB/API already say `bid` |
| åben for bud | open for bids | 19 | 40 | code: `biddingEnabled` |
| Indbakke | Inbox | 67 | 91 | **collision**, see below |
| Ønske / Ønsker | Wishlist | 37 | 14 | code already says `wishlist` |
| Profil | Profile | 89 | 38 | |
| Peer Profil | Peer profile | 16 | 20 | |
| Favorit | Favorite | 20 | 10 | code already says `favorite` |
| Handel | Deal | 6 | 0 | not built yet |
| genveje | Collection shortcuts | 45 | 49 | contract already says `shortcuts` |
| stamdata | Master data | 51 (incl. `.cursor`) | 168 | admin UI already says "Master Data" |
| Forside, Bagside, Venstre, Højre, Andet | front, back, left, right, other | 72 | 29 | enum already English |
| Beskrivelse / Mærke | description / label | 24 | 9 | |
| Detaljer | Details | 64 | 20 | |
| Beskeder / Aktivitet | Messages / Activity | 42 | 21 | retired views |
| Tjek | needs-check draft | 4 | 20 | quoted where it is the badge text |
| Trøje, Tilføj trøje | Jersey, Add jersey | ~110 | mostly UI copy | |
| Rapportér / Blokér, Vis by, Kom i gang, Rediger | Report / Block, city visibility, get-started sheet, Edit | 52 | mostly UI copy | |

**Inbox collision.** `CONTEXT.md` already defines **Inbox** as Optio's page of items waiting on the approver. Proposal: the collector place becomes **Inbox**, Optio's becomes **Optio Inbox**.

## Routes

| Now | Proposed |
| --- | --- |
| `profile/indstillinger` | `profile/settings` |
| `profile/kontoindstillinger` | `profile/account-settings` |
| `profile/privatlivsindstillinger` | `profile/privacy-settings` |
| `profile/cookie-indstillinger` | `profile/cookie-settings` |
| `profile/email-notifikationer` | `profile/email-notifications` |
| `profile/push-notifikationer` | `profile/push-notifications` |
| `profile/administrer-kontodata` | `profile/manage-account-data` |
| `profile/skift-email` | `profile/change-email` |
| `profile/min-lokation` | `profile/my-location` |
| `profile/moerk-tilstand` | `profile/dark-mode` |
| `profile/sprog` | `profile/language` |
| `profile/favoritter` | `profile/favorites` |
| `profile/se-som-andre` (PR 508) | `profile/view-as-others` |
| admin web `/stamdata/**`, API `GET .../stamdata` | `/master-data/**` |
| mail link `/j/:jerseyId/bud` (PR 505 `links.ts`; PR 506 `mail-link.ts` and `apps/web/public`) | `/j/:jerseyId/bid` |

## Identifiers and files

| Now | Proposed |
| --- | --- |
| `genveje-sheet.tsx`, `genveje-sheet-logic.ts`, `genveje-sheet.test.ts` | `shortcut-sheet*` |
| `Genveje*`, `canSaveGenvej`, `genvejeOpen`, `GENVEJE_AND_HELPER_COPY` (about 12 symbols) | `Shortcut*` equivalents |
| `onTilpasPress` | `onCustomizePress` |
| `AdministrerKontodataScreen` | `ManageAccountDataScreen` |
| `user-jersey-buds.ts`, `declinePendingBudsOnUserJersey`, `declineOtherPendingBudsOnUserJersey`, `RESULT_COLLECTION_BUD_CAPTION`, `bud*` test variables | `bid` equivalents |
| `AdminStamdata*`, `adminStamdata*Schema`, `listStamdata` | `AdminMasterData*` |
| `indstillinger*` / `konto*` variables in `scripts/check-mobile-profile-settings-hub.mjs` | `settings*` / `account*` |
| `INBOX_TABS = ["Beskeder", "Aktivitet"]`, `inbox-inner-pager.tsx` | delete (unused since the one-list inbox) rather than rename |

## Text around the code

- Comments using Danish domain words: about 230 in 113 files.
- Test titles: about 264 candidates in 67 files; quoted UI strings stay.
- Maestro `takeScreenshot` names: 39 of 225 (flow comments too).
- `docs/design-system.md`: the largest manual job. Two headings are read by `apps/mobile/.maestro/design-sections.json`.
- ADRs: not rewritten. One new ADR carries the supersession note and the glossary mapping.

## Risks

| Risk | Detail | Handling |
| --- | --- | --- |
| Existing rule says the opposite | `.cursor/rules/code-english.mdc` forbids mass-renaming shipped route slugs; the guard `danish-code-identifiers.mjs` exempts `apps/mobile/app/` | rewrite the rule, drop the exemption, add the missing stems |
| Open PRs 505-510 | 508 edits every profile route; 505 edits `user-jersey-buds.ts`; 506/510 touch links and wishlist | start code renames after they are merged |
| Deep links | old `kitcollective:///profile/<danish>` paths stop resolving | pre-launch: no redirects |
| API contract | admin `stamdata` path changes | rename API, contract and admin in one PR |
| Evidence runs | renamed screenshot steps show as `new` once | accept |
| CI ratchets | `check-mobile-*` scripts read file paths and design headings | update in the same PR |
| UI copy changing by accident | same words are product text | no blind search-replace; diff user-visible strings before and after |
| German vendor terms | `kader`, `erfolge` are Transfermarkt's German words, not Danish | out of scope unless wanted |

## Order (one PR each)

1. Rule in `AGENTS.md` and `code-english.mdc`, guard, ADR with supersession note. Can start now.
2. `CONTEXT.md` and agent docs glossary. Can start now.
3. After 505-510: identifiers and file names.
4. Profile routes, tests and check scripts.
5. Admin `stamdata` to `master-data`.
6. Comments, test titles, Maestro step names.
7. `docs/design-system.md` and `design-sections.json`.

Each code PR: typecheck, tests, check scripts, and a before/after comparison of user-visible strings.

## Found on the way (not naming work)

The mail link mismatch between PR 505 and PR 506 is reported fixed (`5d01ef89`): 505 now builds `/c/{id}`, `/c/{id}/m/{messageId}` and `/j/{jerseyId}/bud`. Renaming the `/bud` segment must change both sides together, including `apps/web/public`.
