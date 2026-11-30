# Locale files

Every string a collector reads or hears lives here (ADR-0072). `scripts/check-mobile-user-copy.mjs` refuses it elsewhere.

- One file per area in `da/`, exporting one plain object named after the file in camelCase. `da/index.ts` joins them.
- Read it as `import { copy } from "@/locales"`, then `copy.settings.title`.
- Keys are English camelCase, grouped by screen or component. Values are Danish.
- Fixed text is a string. Text with a value in it, or with a plural, is a function: `trialEnds: (date: string) => \`Slutter ${date}.\``. The function owns the whole sentence, including the plural choice; callers never glue words together.
- No `as const` on text: a second language must fit the same type.
- No imports from feature code and no logic beyond plurals and interpolation. Type-only imports are fine, to key a record by a domain union.
- Do not copy text into a module-level constant outside this folder. Read `copy` where it is used, so a later language switch can reach it.
