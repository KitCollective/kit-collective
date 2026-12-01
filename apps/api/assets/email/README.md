# E-mail images

Served by `GET /v1/email/assets/:file` (`apps/api/src/notify/email-assets.controller.ts`) with
`Cache-Control: public, max-age=31536000, immutable`. Only the names in `src/notify/assets.ts`
(`EMAIL_ASSET_FILES`) are served; any other name is a 404.

Exported on 2026-10-28 from the Paper file "KitCollective App", page `09 E-mail`, as @2x PNGs.
Do not redraw them (`docs/design-system.md` → Transactional e-mail → Gaps).

| File | Pixels (@2x) | From Paper |
| --- | --- | --- |
| `lockup-light.v2.png`, `lockup-dark.v2.png` | 291 × 56 | Not from Paper: rendered on 2026-11-30 from `kitcollective-lockup-{black,white}.svg` (brand kit v2.0, see `docs/design-system.md` → Logo) |
| `lockup-light.v1.png`, `lockup-dark.v1.png` | 289 × 56 | Retired brand kit v1.0 lockup. No new mail uses it; it stays served because mails already sent point at it |
| `board-1-{light,dark}.v1.png` | 580 × 540 | `Lys / 05`, `Mørk / 05` → Taktiktavle (1 Angreb) |
| `board-2-{light,dark}.v1.png` | 580 × 540 | `Lys / 01`, `Mørk / 01` → Taktiktavle (2 Midtbane) |
| `board-3-{light,dark}.v1.png` | 580 × 540 | `Lys / 09`, `Mørk / 09` → Taktiktavle (3 Hjørnespark) |
| `board-{1,2,3}-light-phone.v1.png` | 320 × 298 | `Telefon / 05`, `/ 01`, `/ 09` → Taktiktavle (160 × 149) |
| `board-{1,2,3}-dark-phone.v1.png` | 320 × 298 | The dark desktop board at 160 wide: Paper has no dark phone artboards; the drawing is the same at both sizes |
| `edge-{light,dark}-600.v1.png` | 1200 × 132 | The bottom band of `Lys / 01` and `Mørk / 01` → Top: field colour above, canvas ellipse below, board and text removed |
| `edge-light-375.v1.png` | 750 × 121 | The same band of `Telefon / 01` → Top |
| `edge-dark-375.v1.png` | 750 × 121 | The phone curve in the dark field and canvas colours (no dark phone artboard in Paper) |

## E-mail 2.0 (Revision 2026-12-01)

Rendered, never drawn or exported by hand:

```
pnpm --filter @kit/api build && node apps/api/scripts/render-email-assets.mjs
```

| File | Pixels (@2x) | Made from |
| --- | --- | --- |
| `headline-<key>-{light,dark}.v1.png` (twelve keys) | width per headline × 144 or 272 | Saira Extra Condensed 800, uppercase, at twice the 72 / 64 size, with the drawn line breaks. The words and the shown widths are in `src/notify/template/headlines.ts`. Ink on the scheme's ground (`#1B1C1F` on `#FFFFFF`, `#F2F2EF` on `#121315`), no transparency. The image is 8 CSS pixels taller than its line boxes, above the first line, for the ring of an Å |
| `lockup-{light,dark}-ground.v2.png` | 291 × 56 | The pixels of `lockup-{light,dark}.v2.png` on the scheme's ground instead of on transparency |
| `saira-extra-condensed-800.v1.ttf` | | An unchanged copy of the Saira Extra Condensed ExtraBold file from `@expo-google-fonts/saira-extra-condensed` (SIL Open Font License 1.1). The mail loads it with `@font-face` for the live numerals; served as `font/ttf` |

The 2.0 images carry their ground on purpose: a client that inverts the page on its own and
ignores the dark styles leaves images alone, so dark ink on transparency would vanish there. On
its ground the headline and the lockup stay readable in every case.

The fixture pages (every 2.0 mail with fixed data, light, dark and 375) are written by
`node apps/api/scripts/write-email-fixtures.mjs`; see the top of that file.

## E-mail 1.0 (Revision 2026-10-10, until ticket 06 of `.scratch/email-2-0` removes it)

Boards have a transparent background, so they sit on the field colour of either scheme. The edge
images carry their colours, so a client that forces inversion still shows one coherent curve.

**Known difference from Paper:** in Paper the board is drawn 290 × 270 and bleeds off the top
right of the field; the template shows it at 164 × 153 in its own cell beside the text.

A changed drawing gets a new version suffix (`.v2.png`) and a bump of `VERSION` in `assets.ts`;
never overwrite a published file, the cache is immutable.
