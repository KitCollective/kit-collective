# 07 · Crest filter and count on Samling

Status: built, not landed
Milestone: 2 · Samling og trøje
Blocked by: 06
write-scope: apps/mobile/app/(tabs)/collection/**, apps/mobile/src/collection/**, apps/mobile/src/ui/**

## Boards (Paper page 20)
- Samling · Filtreret · Arsenal
- Samling · Filtreret · intet resultat

## What to build
Replace the shortcut chips and facts block with `CrestFilterBar`. Collection shortcuts are removed from the app (decided by Nicklas, 2026-11-29); the `Samling · Genveje · rediger` drawing is not built. Saved shortcut data and its API stay untouched.

## Acceptance criteria
- [x] "Alle" plus one crest per club and national team in the collection; one tap filters.
- [x] A filter with no result says so and offers to clear it.
- [x] The raised count follows the filter.
- [x] No way to create, edit or apply a shortcut remains in the app.

## State 2026-11-30

Built, not landed. Proven by unit tests and source checks only: **nothing was seen on a simulator or device**, and no device flow was run (KIT-286 is rewritten, other flows now wait for `crest-filter-bar`).

- **Raised count**: the count beside the team heading follows the filter; the header keeps the whole collection, as `Samling · Filtreret · Arsenal` draws it.
- **Not drawn, kept from the earlier lock**: the Vis og sortér control leads the crest bar. No board shows how to open that sheet once the shortcut row is gone. Needs a design decision.
- **Not built**: the `+4` overflow on the boards. No behaviour is drawn, so every crest is in the bar and the bar scrolls.
- **Copy not drawn**: only "Ingen private Arsenal-trøjer" is drawn; the open-for-bid and with-bid titles follow its pattern.
- **Order** of crests: first appearance in the latest-added list.
- **Shared component gaps**: `EmptyState` cannot draw one hanger with a secondary action (`FilteredEmpty` is its own component); no 26 pt print role for "Alle" (`seasonSm` used).
- **Outside the write-scope**: `src/profile/own-view-model.ts` (view-model signature), three tests in `apps/mobile/tests/`, device flows.
- **Tests removed** with their feature: the facts block tests and the shortcut-narrowing test.
- **Follow-up**: the shortcut files (`components/genveje-sheet*`, `shortcut-chip-row`, `facet-picker-overlay`, `api/shortcuts`, the overview prefetch) are no longer mounted from Samling but still exist. Deleting them also empties two ratchets (`check-mobile-collection-ui-evidence`, `check-mobile-drag-reorder`), so a person should approve that.

