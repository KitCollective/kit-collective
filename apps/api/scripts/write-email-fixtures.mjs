// Writes every E-mail 2.0 mail the fixture list knows, with fixed data, as HTML pages:
// each mail as it is sent, pinned to light and to dark, and at 375 in both.
//
//   pnpm --filter @kit/api build
//   node apps/api/scripts/write-email-fixtures.mjs [--out <dir>] [--asset-base <url>]
//
// Default: apps/api/dist/email-fixtures (ignored by git), with the mail images copied beside
// the pages so the folder opens in a browser as it is. To paste a page into a mail client the
// images must be public: pass --asset-base with the URL of an API's /v1/email/assets.
// Nothing is sent.
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, "../dist/notify");
const assetDir = path.join(here, "../assets/email");

function option(name) {
  const index = process.argv.indexOf(name);
  return index < 0 ? undefined : process.argv[index + 1];
}

const { EMAIL_ASSET_FILES } = await import(path.join(dist, "assets.js")).catch(() => {
  throw new Error("Build the API first: pnpm --filter @kit/api build");
});
const { fixturePages } = await import(path.join(dist, "template/fixtures-2.js"));
const { LEGAL_PLACEHOLDER, SUPPORT_PLACEHOLDER } = await import(path.join(dist, "email-config.js"));

const out = path.resolve(option("--out") ?? path.join(here, "../dist/email-fixtures"));
const assetBase = option("--asset-base");
await mkdir(path.join(out, "sample"), { recursive: true });

if (!assetBase) {
  await mkdir(path.join(out, "assets"), { recursive: true });
  for (const file of EMAIL_ASSET_FILES) {
    await copyFile(path.join(assetDir, file), path.join(out, "assets", file));
  }
}

// A drawn shirt and a drawn crest: fixture pages never show a collector's photograph.
const shirt = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="840"><rect width="100%" height="100%" fill="#d9d4c8"/><path d="M400 40 L160 180 L250 400 L360 340 L360 840 L840 840 L840 340 L950 400 L1040 180 L800 40 Q600 160 400 40 Z" fill="#b3202a" stroke="#00000030" stroke-width="6"/><circle cx="760" cy="300" r="46" fill="#00000040"/></svg>`;
await sharp(Buffer.from(shirt)).jpeg({ quality: 84 }).toFile(path.join(out, "sample/jersey.jpg"));
const crest = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><path d="M16 8 H80 V52 C80 72 64 84 48 90 C32 84 16 72 16 52 Z" fill="#b3202a" stroke="#1B1C1F" stroke-width="4"/></svg>`;
await sharp(Buffer.from(crest)).png().toFile(path.join(out, "sample/crest.png"));

const pages = fixturePages({
  assetBaseUrl: (assetBase ?? "assets").replace(/\/$/, ""),
  supportAddress: SUPPORT_PLACEHOLDER,
  legalLine: process.env.EMAIL_LEGAL_LINE?.trim() || LEGAL_PLACEHOLDER,
});
for (const page of pages) {
  await writeFile(path.join(out, page.file), page.html);
}
process.stdout.write(`${pages.length} pages in ${out}\n`);
