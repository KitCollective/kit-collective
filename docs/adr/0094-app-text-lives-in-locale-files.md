# The app's text lives in locale files

Renumbered from ADR-0072 (ENG-65): two files had that number.

2026-11-30. Status: proposed. Builds on ADR-0070 (product copy stays Danish). Pulls the first slice of `.scratch/trojerummet-1-0/issues/34-english.md` forward.

Copy sat partly in per-area copy files and mostly inside components, view models and API clients, so a wording change meant searching the app, and every new screen added to the work of a second language.

## Decision

1. **Every string a collector reads or hears in `apps/mobile` lives in `apps/mobile/src/locales/<language>/<area>.ts`**, including accessibility labels and error messages that can reach the screen. Developer output stays where it is.
2. **Plain TypeScript, no i18n library.** An area is an object. Text with a value or a plural is a function that owns the whole sentence. `copy` from `@/locales` is typed as `Copy`, so a second language must fill every key with the same shape.
3. **Only Danish now.** English and the language choice stay in ticket 34.
4. **A ratchet enforces it.** `scripts/check-mobile-user-copy.mjs` refuses user-facing literals outside the locale folder. What was not moved is listed string by string in `scripts/mobile-copy-baseline.json`, which may only shrink.
5. **Checks that read copy follow the text**: they look at the locale file and at the use of the key.

The API's mail and notification copy under `apps/api/src/notify/kinds` is not covered.

## Consequences

- Rules for writing a locale file: `apps/mobile/src/locales/README.md`.
- The check recognises text by where it is used and by Danish words, so it can miss a lowercase word with no æ, ø or å in an unusual position. A miss is a gap to close in the check, not permission.
- A string that is text-shaped but is data (stored, sent or compared) stays in the baseline until it is separated from its label.
- Switching language without restart needs `copy` to become selectable at run time. Text must be read where it is used, not copied into constants outside the locale folder.

## Update, ticket 34

English now exists beside Danish, and the language choice in Profil (Indstillinger › Sprog) changes the text without a restart. Point 3 ("Only Danish now") is superseded; points 1, 2 and 4 stand. `copy` stays plain TypeScript but is a live view on the chosen language: `getLocale()`, `setLocale()` and `localeTag()` in `@/locales`. The choice is kept on the device and on the collector's account (`prefs.locale`); Danish is the default, and a stored `sv` or `no` reads Danish until those have text.
