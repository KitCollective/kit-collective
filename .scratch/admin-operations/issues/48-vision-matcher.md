# 48 · Vision Matcher says why a suggestion missed, in plain words

Status: built
Blocked by: 42, 43
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**, apps/api/src/vision/**, packages/domain/src/**, packages/domain/tests/**, packages/domain/package.json, packages/api-contract/tests/**
Stories: 100, 101, 102, 103

## What to build
One Vision Matcher place with two Segmented views. Saves: a ranked count of why suggestions missed over the last 30 days, then one row per Save with what was saved, what was suggested (wrong fields struck through), fields right out of three and the outcome in plain words. Proposals: Vision improve with how many Saves each was seen in; Apply and Dismiss only while open; an applied alias shows on the team's page.

## Acceptance criteria
- [x] The outcome words are Accepted, Unknown name, Not in catalog, Wrong guess, No suggestion, mapped once from the eval classes in `@kit/domain`; an eval class without a word is a test failure.
- [x] The miss ranking counts the last 30 days by outcome, most first, as a ranked list (a bar per reason, no chart).
- [x] Proposals are sorted by Saves seen in; a closed proposal shows no Apply or Dismiss and the API refuses them (409).
- [x] An alias applied from a proposal appears on that team's page with who applied it, and can be removed there (audited).
- [x] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
The Vision admin endpoints over HTTP against a real Postgres with Saves of each outcome; Admin behaviour tests against a fake API.

## Notes
- The miss ranking is a ranked list, not a chart: charts are not in the lock (Milestone 5).

## State 2026-12-05

Built. Write-scope widened by the two test folders and the domain test script (`packages/domain/tests/**`, `packages/domain/package.json`, `packages/api-contract/tests/**`): the outcome words are tested where they live.

Domain: `VISION_OUTCOME_WORDS` maps each eval class to its word (Accepted, Unknown name, Not in catalog, Wrong guess, No suggestion), `VISION_MISS_CLASSES` is every class but `accepted`, and `VISION_IMPROVE_KIND_OUTCOME` names the miss each proposal kind fixes (alias → Unknown name, seed → Not in catalog, prompt → Wrong guess). A class without a word fails `packages/domain/tests/vision-outcome.test.mjs` and the type check. New audit action `catalog_alias.removed`.

API: `/v1/admin/vision/labels` answers `totalAll`, `views` (saves, open proposals), an `outcome` facet over every labelled Save, `misses` (the last 30 days by miss class, most first, a class with none left out) and per row the `userJersey` and its first photo as `photoPath`. `/v1/admin/vision/improve` sorts by Saves seen in (`count`), then last seen, and answers `totalAll`, `views` and a `status` facet. Apply and Dismiss take an optional `reason` that goes into the audit record (an empty one is 400); a closed proposal is still 409. New `/v1/admin/catalog/clubs/:clubId/aliases` lists a club's aliases with who last applied each from the audit log (`vision_improve.applied` naming this club and text), and `POST …/:aliasId/remove` with a reason deletes an alias added in Admin and audits it; a seeded alias is 409 (the next seed run brings it back), another club's alias or a label is 404.

Admin: `/vision` is one place with Saves and Proposals as a Segmented view with counts; the view is in the address (`view=proposals`) and switching drops the other view's filter. Saves: the miss ranking above the table, then the shared data table (photo, saved club over season · type, suggested with the wrong fields struck through, Right as a Ratio of three, Outcome as a neutral status pill, date), an Outcome filter with counts, a row menu that opens the saved jersey. Proposals: Suggested, Saved as, Miss (in outcome words), Seen in, Last seen, Status; a Status filter with counts, Open first; Apply and Dismiss in the row menu of an open proposal only, each in a sheet with the consequence, the status change and a required reason, then a toast with the audit link. The club record page has an Aliases section: text, locale, "Applied by @handle, date", "Seeded" or "Added in Admin", and Remove (sheet with a reason, toast with the audit link) on an alias added in Admin. The two Vision tables are gone from the old Collectors page; an old `?table=vision-improve` address opens the Proposals view.

Gaps (flagged, not invented):
- The miss ranking reuses the Ratio cell's 6 px bar as a ranked list above the table; the lock names the Ratio cell but no summary block above a list.
- The struck-through wrong fields use the browser's `<del>` line; the lock has no strike style.
- Outcome pills are neutral: a miss is not a state that needs attention per row, so no tone. Say if Wrong guess or No suggestion should carry `warning`.
- A prompt proposal has no suggested or saved identity (it carries a field only), so its row reads "—" in both columns and its menu label "— → —". Naming the field ("Type") would need a word per field.
- A Save has no record page; its row menu opens the collector's jersey instead.
- The API keeps the reason optional on Apply and Dismiss for older callers; Admin always sends one.

Tests: domain `vision-outcome.test.mjs` (new, 4); contract `admin-vision-labels` and `admin-vision-improve` (views, facets, misses, the decision reason); API `admin-vision-matcher.test.ts` (new, 19: each outcome, the 30-day window, the ranking, the facets, photo, the proposal order and state counts, the reason of Apply and Dismiss in the audit log, the alias on the team's page with its applier, a seeded alias applied again, the same spelling on another team, removal, refusals, Staff only); Admin `vision-matcher.test.tsx` (new, 15), `club-aliases.test.tsx` (new, 5), `vision-tables.test.tsx` rewritten as the paging of the new page, `admin-routes`, `list-view`, `places` and `auth-ops` for the new place.

Mutation runs: Admin 28 over the Vision page and the aliases section, 25 caught first; the rest closed by the paging file (the Saves offset), a test that switching view drops the filter, and one for an alias added in Admin with no applier on record. API 20 over the Vision service and the aliases service, 14 caught first; two survivors were dead conditions and are removed (the ranking dropped Accepted twice, and a grouped count is never zero), the rest closed by tests for the Saves count under a filter, the order by Seen in against a later last seen, the reason of an Apply in the audit log, and a seeded alias that a proposal applies again staying seeded.

Checked in the browser on a copy of the local demo database with Saves of each outcome (seven older than 30 days) and four proposals: the ranking (Unknown name 6, Wrong guess 4, Not in catalog 2, No suggestion 1), struck fields and Right, the proposals by Seen in, Apply with a reason (toast, audit link, the reason in `staff_audit`), no menu on an applied proposal, the alias on FC København with "Applied by", and Remove with a reason.
