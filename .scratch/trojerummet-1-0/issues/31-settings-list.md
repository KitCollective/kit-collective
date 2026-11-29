# 31 · Settings as one list

Status: ready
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
- [ ] Every row shows its current value.
- [ ] Removed pages are gone from the router.
- [ ] Blocks can be seen and lifted.
- [ ] Log out all devices revokes every session.
