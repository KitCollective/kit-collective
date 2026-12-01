# 27 · Ønsker in the new look

Status: landed on development, not seen
Milestone: 5 · Ønsker og Plus
Blocked by: 06
write-scope: apps/mobile/app/(tabs)/wishlist/**, apps/mobile/app/wish.tsx, apps/mobile/src/wishlist/**, apps/mobile/src/ui/**

## Boards (Paper page 20)
- 06 Ønsker
- Ønsker · Fanen · Ingen ønsker
- Ønsker · Fanen · Uden Plus
- Ønsker · Fanen · Plus udløbet
- Ønsker · Nyt ønske · Udfyldt
- Ønsker · Fanen · Mere-ark
- Ønsker · Fanen · Slet ønske

## What to build
These screens work today in the old look; restyle them with `WishMatch` and `WishRow`. Keep the live match count on the form if it has landed.

## Acceptance criteria
- [x] A found wish is a large photo with one action; others are rows.
- [x] Without Plus and lapsed keep today's behaviour.

## State 2026-11-30

Ticked on tests only (view model and recipes). No device flow has run.

Seen on the iOS 27 simulator (2026-11-30, local API, a cached native binary with this branch's JavaScript swapped in): Nyt ønske with the match count at none, one and two, set by size and type only. The list was seen with one searching wish.

Not seen (apart from the above): Ønsker with found and searching wishes, with several found wishes, empty, without Plus, Plus expired, loading, More, the delete confirm, Nyt ønske and Rediger ønske, the club and season pickers opened from the new form, Send bud from a found wish and the way back, dark, large text, VoiceOver, Android.

The user applied the ratchet patch for `tests/wishlist-ui-evidence.test.ts` on 2026-11-30: it now looks for the hairline in the row recipe (`src/wishlist/wish-row-style.ts`).

The live match count (`factory/wishlist-match-row`) is merged into the new form: its row sits above Gem ønske, in `WishSaveDock`, as the board draws it (two thumbs and one line, no filled box). The row hides while the answer is on its way and if the request fails.

## Where the build differs from the board, and gaps

- The wish list response has no crest mark, so every crest shows its first letter. The API needs a mark URL on the entry and on the form's picker items (not in this write-scope).
- The response has no player or city, so a found wish is titled by the wish and says "Dukkede op i dag hos <handle>".
- The board leaves out More on a found wish; it is kept so a found wish can still be edited and deleted.
- Further matches of one wish are small photos under the action (as the More board draws them), so no match is lost.
- Only the newest found wish has the dark Send bud; the others are secondary (one dark action).
- The photo is 4:5 (the locked tile ratio), taller than the board's crop.
- The Uden Plus example has empty photo frames: no jersey photos are bundled. Its price line keeps today's wording.
- Rows read "Barcelona, ude" and "Alle størrelser" on every board, though the lapsed and More boards word them differently.
- The grey-to-colour moment is ticket 29.
- The delete and More copy is the board's ("Slet ønsket?", "Slet ønske").
- The match count line is `headingSm` (14/18) where the board has 15/20, and the space under it is 12 where the board has 14: the type and space scales have neither value.

## Shared component gaps (not changed)

- `ScreenHeader`: the action is always filled dark; board 06 draws it quiet beside Send bud.
- `Sheet`: no header slot for a crest and a season, so More titles itself with the wish.
- `ListRow`: Rediger shows a chevron, and its margin doubles inside a `Sheet`.
- `Button`: no spoken name apart from the label, so every lapsed row says just "Slet".
- `EmptyState`: three hangers, the board draws one.
- The club and season pickers are still the old look.
