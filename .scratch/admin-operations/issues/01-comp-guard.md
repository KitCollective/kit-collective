# 01 · Comp never overwrites a paid plan

Status: draft
Blocked by: none
write-scope: apps/api/src/billing/**, packages/api-contract/src/admin/billing.ts, apps/admin/src/components/GrantCompSheet.tsx, apps/admin/src/pages/CollectorUserDrillPage.tsx
Stories: 1, 2

## What to build
A Comp grant is refused while the Collector has a live `iap_apple` or `iap_google` Entitlement, and refused when expires is not in the future. Admin shows why. A live trial or an expired store Entitlement can still be replaced.

## Acceptance criteria
- [ ] Comp on a live store Entitlement is a 409 with a stable code, and the row is unchanged.
- [ ] Comp on an expired store Entitlement, on a trial and on no Entitlement still works.
- [ ] An expires that is now or in the past is a 400 and changes nothing.
- [ ] A store purchase that lands between the check and the write is not overwritten (the check and the write are one transaction).
- [ ] Admin shows the refusal as a sentence, and the date field does not offer a past date.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The first commit is the failing test that shows the defect.
