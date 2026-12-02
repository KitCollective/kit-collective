# 01 · Comp never overwrites a paid plan

Status: merged on development 2026-12-02
Blocked by: none
write-scope: apps/api/src/billing/**, packages/api-contract/src/admin/billing.ts, apps/admin/src/components/GrantCompSheet.tsx, apps/admin/src/pages/CollectorUserDrillPage.tsx
Stories: 1, 2

## What to build
A Comp grant is refused while the Collector has a live `iap_apple` or `iap_google` Entitlement, and refused when expires is not in the future. Admin shows why. A live trial or an expired store Entitlement can still be replaced.

## Acceptance criteria
- [x] Comp on a live store Entitlement is a 409 with a stable code, and the row is unchanged.
- [x] Comp on an expired store Entitlement, on a trial and on no Entitlement still works.
- [x] An expires that is now or in the past is a 400 and changes nothing.
- [x] A store purchase that lands between the check and the write is not overwritten (the check and the write are one transaction).
- [x] Admin shows the refusal as a sentence, and the date field does not offer a past date.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The first commit is the failing test that shows the defect.

## State 2026-12-01

Built. Tests in `admin-comp-guard.test.ts`. Seen in Admin on a local API: the refusal shows as a sentence, and a past date cannot be submitted (with ticket 13's fix in the local build; without it no PATCH leaves the browser). Until story 59 there is no way to end a Comp early: a past date used to do it.
