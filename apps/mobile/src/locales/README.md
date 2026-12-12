# Locale files

Every string a collector reads or hears lives here (ADR-0094). `scripts/check-mobile-user-copy.mjs` refuses it elsewhere.

- One file per area in `da/` and in `en/`, exporting one plain object named after the file in camelCase. `da/index.ts` joins them. `en/` mirrors `da/` key for key: `en/index.ts` is typed `Copy`, and `tests/locale.test.ts` fails when a key, a function's arguments or an array length differs.
- Read it as `import { copy } from "@/locales"`, then `copy.settings.title`.
- Keys are English camelCase, grouped by screen or component. Values are Danish in `da/`, English in `en/`.
- Fixed text is a string. Text with a value in it, or with a plural, is a function: `trialEnds: (date: string) => \`Slutter ${date}.\``. The function owns the whole sentence, including the plural choice; callers never glue words together.
- No `as const` on text: a second language must fit the same type.
- No imports from feature code and no logic beyond plurals and interpolation. Type-only imports are fine, to key a record by a domain union.
- Do not copy text into a module-level constant outside this folder. Read `copy` where it is used, so a language switch reaches it. `copy` is a live view on the language chosen now (`getLocale()`), so `copy.x` read after a switch is the new text; the app root remounts its screens on a switch (`LocaleBoundary`). Dates, times, number formats and sorting follow it through `localeTag()`.
- Names of stored values (kit type, size, photo role) are `copy.labels.*`. Never read `*_LABELS_DA` from `@kit/domain` in the app.
- Adding a language: a folder like `da/`, one entry in `catalogs` in `index.ts`, and the name in `settings.languageNames`.
