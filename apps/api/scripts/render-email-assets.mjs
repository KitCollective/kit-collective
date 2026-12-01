// Renders the E-mail 2.0 image files into apps/api/assets/email (docs/design-system.md →
// Transactional e-mail, Revision 2026-12-01). A PNG is always rendered, never drawn by hand.
//
//   pnpm --filter @kit/api build && node apps/api/scripts/render-email-assets.mjs
//
// Writes, for each of the twelve headlines and each scheme, the headline in Saira Extra
// Condensed 800 uppercase at twice the 72 / 64 size, ink on the scheme's ground; the lockup on
// each scheme's ground; and a copy of the Saira Extra Condensed 800 file the mail loads.
//
// The glyph outlines are read from the font file and drawn as paths, so the result does not
// depend on which fonts the machine has installed.
import { copyFile, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, "../dist/notify");
const assetDir = path.join(here, "../assets/email");

const { asset } = await import(path.join(dist, "assets.js")).catch(() => {
  throw new Error("Build the API first: pnpm --filter @kit/api build");
});
const { HEADLINES, HEADLINE_KEYS, HEADLINE_SIZE, HEADLINE_BLEED_TOP } = await import(
  path.join(dist, "template/headlines.js")
);
const { LIGHT_2, DARK_2 } = await import(path.join(dist, "template/tokens-2.js"));

const require = createRequire(import.meta.url);
// fontkit is the font reader pdfkit already brings; it is resolved through pdfkit so the API
// takes on no dependency of its own for a script that runs by hand.
const fontkit = createRequire(require.resolve("pdfkit"))("fontkit");
const FONT_FILE = require.resolve(
  "@expo-google-fonts/saira-extra-condensed/800ExtraBold/SairaExtraCondensed_800ExtraBold.ttf",
);
const font = fontkit.openSync(FONT_FILE);

const SCALE = 2;
const SCHEMES = { light: LIGHT_2, dark: DARK_2 };
const fontSize = HEADLINE_SIZE.fontSize * SCALE;
const lineHeight = HEADLINE_SIZE.lineHeight * SCALE;
const bleedTop = HEADLINE_BLEED_TOP * SCALE;
const unit = fontSize / font.unitsPerEm;
// Where CSS puts the baseline in a line box: half the leading, then the ascent.
const baselineInLine = (lineHeight - (font.ascent - font.descent) * unit) / 2 + font.ascent * unit;

/** One headline as glyph paths, with its size in image pixels. */
function layOut(key) {
  const paths = [];
  let advance = 0;
  let inkTop = Number.POSITIVE_INFINITY;
  let inkBottom = Number.NEGATIVE_INFINITY;
  HEADLINES[key].lines.forEach((line, index) => {
    const run = font.layout(line.toLocaleUpperCase("da-DK"));
    const baseline = bleedTop + index * lineHeight + baselineInLine;
    let x = 0;
    run.glyphs.forEach((glyph, glyphIndex) => {
      const position = run.positions[glyphIndex];
      const left = (x + position.xOffset) * unit;
      const top = baseline - position.yOffset * unit;
      const d = glyph.path.toSVG();
      if (d) {
        paths.push(
          `<path transform="translate(${left} ${top}) scale(${unit} ${-unit})" d="${d}"/>`,
        );
        inkTop = Math.min(inkTop, top - glyph.bbox.maxY * unit);
        inkBottom = Math.max(inkBottom, top - glyph.bbox.minY * unit);
      }
      x += position.xAdvance;
    });
    advance = Math.max(advance, x * unit);
  });
  const width = Math.ceil(advance / SCALE) * SCALE;
  const height = bleedTop + HEADLINES[key].lines.length * lineHeight;
  if (inkTop < 0 || inkBottom > height) {
    throw new Error(`${key}: the ink leaves the image (${inkTop} to ${inkBottom} of ${height})`);
  }
  return { paths: paths.join(""), width, height };
}

const stale = HEADLINE_KEYS.filter((key) => layOut(key).width / SCALE !== HEADLINES[key].width);
if (stale.length > 0) {
  const measured = stale.map((key) => `  "${key}": width ${layOut(key).width / SCALE}`);
  throw new Error(
    `template/headlines.ts holds a stale width. Set these, build and run again:\n${measured.join("\n")}`,
  );
}

let bytes = 0;
async function writePng(file, image) {
  // Two flat colours and their blend: a small palette holds it, and the file stays opaque.
  const png = await image
    .removeAlpha()
    .png({ palette: true, colours: 64, compressionLevel: 9 })
    .toBuffer();
  await writeFile(path.join(assetDir, file), png);
  bytes += png.length;
  process.stdout.write(`${file}  ${png.length} bytes\n`);
}

for (const [scheme, colours] of Object.entries(SCHEMES)) {
  for (const key of HEADLINE_KEYS) {
    const { paths, width, height } = layOut(key);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${colours.ground}"/><g fill="${colours.ink}">${paths}</g></svg>`;
    await writePng(asset.headline(key, scheme), sharp(Buffer.from(svg)));
  }
  // The same pixels as the published lockup, on the ground instead of on transparency.
  const lockup = await readFile(path.join(assetDir, asset.lockup(scheme)));
  await writePng(asset.lockup2(scheme), sharp(lockup).flatten({ background: colours.ground }));
}

await copyFile(FONT_FILE, path.join(assetDir, asset.numeralFace()));
const face = await readFile(path.join(assetDir, asset.numeralFace()));
process.stdout.write(`${asset.numeralFace()}  ${face.length} bytes\n`);
process.stdout.write(`images ${bytes} bytes, with the font ${bytes + face.length} bytes\n`);
