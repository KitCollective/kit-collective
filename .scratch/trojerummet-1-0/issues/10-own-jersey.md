# 10 · Own jersey page

Status: ready
Milestone: 2 · Samling og trøje
Blocked by: 06
write-scope: apps/mobile/app/(tabs)/collection/[jerseyId].tsx, apps/mobile/src/jersey-detail/**, apps/mobile/src/ui/**

## Boards (Paper page 20)
- 03 Egen trøje
- Egen trøje · Mere
- Egen trøje · Slet · bekræft
- Egen trøje · Åben for bud · slået til
- Egen trøje · Mangler oplysninger

## What to build
`JerseyHeader`, bid row, `FactsRow`, `PhotoStrip` and switches. No player block, no label box. Condition shows today's value until 13 lands.

## Acceptance criteria
- [ ] Facts show without boxes; missing facts are offered as an action.
- [ ] Open for bid can be switched on the page.
- [ ] Delete asks first.
- [ ] Loading error can be retried (not drawn: follow the system error board).
