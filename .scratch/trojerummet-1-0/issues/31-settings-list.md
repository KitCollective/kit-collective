# 31 · Settings as one list

Status: built, not landed, blocked on one ratchet decision
Milestone: 6 · Profil og privatliv
Blocked by: 30
write-scope: apps/mobile/app/(tabs)/profile/**, apps/api/src/identity/**, packages/api-contract/src/identity/**

## Boards (Paper page 20)
- Profil · Indstillinger · Én liste
- Profil · Udseende-ark · System valgt
- Profil · Valgt · Sprog
- Profil · Skift e-mail · Ny adresse
- Profil · Skift e-mail · Kode
- Profil · Log ud-ark · Bekræft
- Profil · Forslag · Log ud-ark
- Profil · Slet konto-ark · Bekræft
- Profil · Blokerede samlere · Liste
- Profil · Blokerede samlere · Tom
- Profil · Blokerede samlere · Fjern, bekræft
- Profil · KitCollective+ · Gratis prøve
- Profil · KitCollective+ · Betalt plan
- Profil · KitCollective+ · Udløbet

## What to build
One flat list with current values. Remove login history, cookie page, Facebook and password rows. Log out offers this device or all devices. `Profil · Forslag · Indstillinger` is an alternative drawing, not the source.

## Acceptance criteria
- [x] Every row shows its current value.
- [ ] Removed pages are gone from the router.
- [ ] Blocks can be seen and lifted.
- [ ] Log out all devices revokes every session.

## State 2026-11-29

Mobile tests, typecheck and the repo checks pass, with the one exception below.

**Blocked, needs a person**: `scripts/tests/check-mobile-profile-settings-hub.test.mjs` fails (4 tests). The ratchet `scripts/check-mobile-profile-settings-hub.mjs` still requires the old hub (four old section labels, `kontoindstillinger.tsx` with a phone row, the two notification pages), all of which this ticket replaces. Agents never loosen a ratchet (`docs/agents/error-ratcheting.md`), so it is unchanged. A proposed replacement for both files is saved outside the repo as `ticket31-settings-ratchet-proposal.patch` in the session notes folder.

Criteria left open:

- **Removed pages**: `kontoindstillinger`, `sprog`, `moerk-tilstand` and the two notification pages are gone, as are the login history, Facebook and password rows. **The cookie page stays**: it is the only place consent can be withdrawn, and its replacement (`Profil · Cookies · Valg`, Data og samtykke) belongs to ticket 33.
- **Blocks** and **log out everywhere**: `apps/api/tests/identity-blocks.test.ts` is written but **not run** (no test database was used on this machine). CI proves it.

Choices made:

- Log out follows `Profil · Forslag · Log ud-ark`: the ticket asks for both "this device" and "all devices", and only that board offers them. A failed log out everywhere keeps the Collector signed in and says so.
- Notifikationer is one page with the existing switches; ticket 32 replaces them. Privatlivsvalg and Mine data open the existing pages; ticket 33 rebuilds them.
- Rows that only open something (Notifikationer, Privatlivsvalg, Cookies, Mine data) show no value, as drawn.
- `GET /v1/identity/blocks` and `DELETE /v1/identity/blocks/:collectorId` are in the identity module. `packages/api-contract/src/index.ts` needed one export, outside the write-scope.

- **Not seen**: nothing was opened on a simulator or device. The KIT-276 device flow was updated and not run.
- **Not built**: the Køn row (no gender in API or database). The e-mail code step still uses the first session's `CodeScreen`. The KitCollective+ page has no hero photo and no plan period ("Årsplan"): the Entitlement carries neither. "Never had Plus" is not drawn; it says Ikke aktiv.

Gaps in `src/ui`: `ListRow` has no plain action without a chevron (Log ud), `Button` takes no spoken name (every Fjern blokering sounds the same), `Sheet` takes no picture above its title.
