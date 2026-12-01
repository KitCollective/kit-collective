# 33 · Privacy choices, data, help and export

Status: landed on development
Milestone: 6 · Profil og privatliv
Blocked by: 31
write-scope: apps/mobile/app/(tabs)/profile/**, apps/api/src/identity/**, apps/api/src/collection/**, packages/db/**, packages/api-contract/src/**

## Boards (Paper page 20)
- Profil · Valgt · Privatlivsvalg
- Profil · Forslag · Data og samtykke
- Profil · Mine data · Oversigt (forslag)
- Profil · Cookies · Valg
- Profil · Forslag · Hjælp og kontakt
- Profil · Forslag · Om KitCollective
- Profil · Forslag · Hent din samling

## What to build
Privacy choices that change behaviour, consent, help, about and a jersey list to download, plus "new jerseys are private". Several boards are proposals: pick one per subject.

## Acceptance criteria
- [x] Suggestions off removes personal ordering in search and news.
- [x] Remember what I have seen off deletes the list.
- [x] Export holds the Collector's own jerseys only.
- [x] Accept and refuse have equal weight.

## State 2026-11-30

Decided by Nicklas: the export is both PDF (with photos) and spreadsheet; "Senest sete" is built, with a shelf at the bottom of Søg; terms, privacy policy and support rows stay hidden until the addresses exist (`apps/mobile/src/links/legal-links.ts`).

Boards used: `Profil · Valgt · Privatlivsvalg`, `Profil · Forslag · Data og samtykke` (equal buttons; the `Cookies · Valg` drawing has a filled Accept and was not used), `Profil · Mine data · Oversigt`, `Hjælp og kontakt`, `Om KitCollective`, `Hent din samling`.

Choices made:

- The new rows sit inside the four existing settings sections (the ratchet allows four): "Data og samtykke", "Nye trøjer er private" and "Hent din samling" under Privatliv, help and about under App. "Cookies" and "Mine data" rows are gone; Mine data is opened from Data og samtykke.
- "Suggestions on" orders Åbne for bud with the Collector's own sides first; off also shows popular sides instead of Dine hold. No personalised news exists yet, so there is nothing to remove there.
- "Om KitCollective" has no photo: the design lock allows only API photos, apart from the welcome rail.
- The favourite-notification switch left Privatlivsvalg (not on the board). Its flag is still stored; ticket 32 gives it a home.
- Migration `0062_privacy_recently_seen`. If ticket 19 lands first, this one is renumbered.
- Outside the write-scope: `apps/mobile/src/**`, `apps/mobile/app/(tabs)/search/index.tsx`, `CONTEXT.md`, new dependencies (`pdfkit` and two font packages in the API, `expo-sharing` in the app).

Open:

- Vilkår, privatlivspolitik and support e-mail addresses.
- `expo-sharing` is a native module: the share sheet needs a new native build. A full build was not possible (8 GB free, the script asks for 12), so **the share sheet is not seen**; a build without the module shows "Kunne ikke hente listen".
- Device flows were not written or run.

Seen on the simulator (2026-11-30, this commit's JavaScript in a cached binary, local API): settings, Privatlivsvalg, Data og samtykke (accept all), Mine data, Hent din samling, help, about, Senest sete on Søg, and both switches off removing Dine hold and Senest sete. Dark mode, Dynamic Type, VoiceOver and Android are unseen.
