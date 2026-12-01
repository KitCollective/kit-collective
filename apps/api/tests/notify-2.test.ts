import "reflect-metadata";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asset, EMAIL_ASSET_FILES } from "../dist/notify/assets.js";
import { EmailAssetsController } from "../dist/notify/email-assets.controller.js";
import { fixturePages, MAIL_2_FIXTURES } from "../dist/notify/template/fixtures-2.js";
import {
  HEADLINE_BLEED_TOP,
  HEADLINE_KEYS,
  HEADLINES,
  headlineSize,
} from "../dist/notify/template/headlines.js";
import { LEGAL_SENDER_LINE, renderMail2 } from "../dist/notify/template/render-2.js";
import type { Mail2Definition, UnderRail } from "../dist/notify/template/types-2.js";

const CONFIG = {
  assetBaseUrl: "https://assets.test/email",
  supportAddress: "hjaelp@example.test",
  legalLine: "Eksempel ApS, Eksempelvej 1, CVR 00000000",
};

const ASSET_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../assets/email");

/** Visible text only: the style blocks, tags and images are dropped, as with images blocked. */
function visibleText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/g, "")
    .replace(/<title[\s\S]*?<\/title>/g, "")
    .replace(/<img[^>]*>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&zwnj;/g, " ")
    .replace(/\s+/g, " ");
}

/** What a client shows for a blocked image: its alt text. */
function altTexts(html: string): string[] {
  return [...html.matchAll(/<img[^>]*\salt="([^"]*)"/g)].map((match) => match[1] ?? "");
}

function styleBlocks(html: string): string {
  return [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((match) => match[1]).join("\n");
}

/** The rules inside one `@media (...)` block of the style blocks. */
function mediaBlock(html: string, query: string): string {
  const css = styleBlocks(html);
  const start = css.indexOf(`@media ${query}{`);
  if (start < 0) {
    return "";
  }
  let depth = 0;
  for (let index = css.indexOf("{", start); index < css.length; index += 1) {
    if (css[index] === "{") {
      depth += 1;
    } else if (css[index] === "}") {
      depth -= 1;
      if (depth === 0) {
        return css.slice(start, index + 1);
      }
    }
  }
  return "";
}

type JerseyData = { handle: string; club: string; amount: string; photoUrl: string };

const jerseyMail: Mail2Definition<JerseyData> = {
  headline: "bid-new",
  subject: () => "Nyt bud på din trøje",
  preheader: () => "Et bud venter.",
  supportingLine: ({ handle, club }) => `${handle} har budt på din ${club}.`,
  underRail: ({ photoUrl, club }) => ({ kind: "photo", url: photoUrl, alt: club }),
  jerseyRow: ({ club, amount }) => ({
    crestUrl: "https://img.test/crest.png",
    name: club,
    detail: "Hjemme, Henry 12, str. M",
    right: { kind: "amount", text: amount, state: "live" },
  }),
  button: { label: "Se buddet", target: () => "https://app.test/bid?a=1&b=2" },
  mutedLine: () => "Et bud er ikke et køb.",
  reasonLine: ({ club }) => `Du får denne mail på grund af ${club}.`,
};

const JERSEY: JerseyData = {
  handle: "sofie.b",
  club: "Arsenal",
  amount: "550 kr",
  photoUrl: "https://img.test/photo.jpg",
};

const codeMail: Mail2Definition<{ code: string }> = {
  headline: "login-code",
  subject: ({ code }) => `${code} er din kode`,
  preheader: () => "Gælder i 10 minutter.",
  supportingLine: () => "Skriv den i appen.",
  underRail: ({ code }) => ({ kind: "code", code }),
  mutedLine: () => "Ingen kan logge ind uden den.",
  reasonLine: "Du får denne mail, fordi nogen bad om en kode.",
};

function withUnderRail(underRail: UnderRail): Mail2Definition<null> {
  return {
    headline: "message-new",
    subject: () => "Emne",
    preheader: () => "Forhåndsvisning",
    supportingLine: () => "Underlinje",
    underRail: () => underRail,
    reasonLine: "Årsag",
  };
}

describe("E-mail 2.0 skeleton", () => {
  it("renders head, rail, the thing under the rail, body and footer in that order", () => {
    const { html } = renderMail2(jerseyMail, JERSEY, CONFIG);
    const order = [
      'alt="KitCollective"',
      'alt="Nyt bud på din trøje"',
      "sofie.b har budt på din Arsenal.",
      'class="rail"',
      "https://img.test/photo.jpg",
      "Hjemme, Henry 12, str. M",
      "550 kr",
      "Se buddet",
      "Et bud er ikke et køb.",
      "Du får denne mail på grund af Arsenal.",
      `>${LEGAL_SENDER_LINE}</div>`,
    ].map((needle) => html.indexOf(needle));
    expect(order.every((position) => position >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("closes with the one word KitCollective as the legal sender line, whatever is configured", () => {
    const { html, text } = renderMail2(jerseyMail, JERSEY, CONFIG);
    expect(LEGAL_SENDER_LINE).toBe("KitCollective");
    expect(html).toMatch(/<div class="c-secondary"[^>]*>KitCollective<\/div><\/td><\/tr><\/table>/);
    expect(text.endsWith("\nKitCollective")).toBe(true);
    expect(html).not.toContain("MANGLER");
    expect(html).not.toContain(CONFIG.legalLine);
  });

  it("draws the rail across the full width with no inset", () => {
    const { html } = renderMail2(jerseyMail, JERSEY, CONFIG);
    const rail = html.match(/<td class="rail"[^>]*>/)?.[0] ?? "";
    expect(rail).toContain('height="3"');
    expect(rail).toContain("background:#CFCFCB");
    expect(rail).not.toContain("padding");
    expect(html).toMatch(/<tr><td class="rail"/);
  });

  it("picks the headline image by key, in both schemes, with the headline as alt text", () => {
    const { html, text } = renderMail2(jerseyMail, JERSEY, CONFIG);
    for (const scheme of ["light", "dark"] as const) {
      expect(html).toContain(`${CONFIG.assetBaseUrl}/${asset.headline("bid-new", scheme)}`);
    }
    expect(html).not.toContain(asset.headline("login-code", "light"));
    expect(altTexts(html).filter((alt) => alt === "Nyt bud på din trøje")).toHaveLength(2);
    expect(text.split("\n")[0]).toBe("Nyt bud på din trøje");
  });

  it("has no way to pass a free-text headline", () => {
    const freeText: Mail2Definition<null> = {
      ...withUnderRail({ kind: "none" }),
      // @ts-expect-error a headline is one of the twelve keys
      headline: "Hej Sofie",
    };
    expect(() => renderMail2(freeText, null, CONFIG)).toThrow(/headline/i);
  });

  it("refuses a second button and a second muted line in the type", () => {
    const twoOfEach: Mail2Definition<null> = {
      ...withUnderRail({ kind: "none" }),
      // @ts-expect-error a mail has at most one button
      button: [
        { label: "En", target: () => "https://app.test/1" },
        { label: "To", target: () => "https://app.test/2" },
      ],
      // @ts-expect-error a mail has at most one muted line
      mutedLine: [() => "En", () => "To"],
    };
    expect(twoOfEach.headline).toBe("message-new");
    const { html } = renderMail2(jerseyMail, JERSEY, CONFIG);
    expect(html.match(/class="btn-link"/g)).toHaveLength(1);
    expect(html.match(/class="c-secondary muted"/g)).toHaveLength(1);
  });

  it("shows everything a collector needs with every image blocked", () => {
    const jersey = renderMail2(jerseyMail, JERSEY, CONFIG).html;
    const shown = `${altTexts(jersey).join(" ")} ${visibleText(jersey)}`;
    for (const needed of [
      "Nyt bud på din trøje",
      "sofie.b har budt på din Arsenal.",
      "Arsenal",
      "550 kr",
      "Se buddet",
      "Du får denne mail på grund af Arsenal.",
    ]) {
      expect(shown).toContain(needed);
    }
    expect(visibleText(jersey).trim().endsWith(`Arsenal. ${LEGAL_SENDER_LINE}`)).toBe(true);
    const code = renderMail2(codeMail, { code: "482913" }, CONFIG).html;
    expect(altTexts(code)).toContain("Din kode");
    expect(visibleText(code).replace(/ /g, "")).toContain("482913");
  });

  it("gives a blocked headline image a readable size, weight and colour", () => {
    const { html } = renderMail2(jerseyMail, JERSEY, CONFIG);
    const light = html.match(/<img class="light-only hl[^>]*>/)?.[0] ?? "";
    const dark = html.match(/<img class="dark-only hl[^>]*>/)?.[0] ?? "";
    expect(light).toMatch(/font-size:\d\dpx/);
    expect(light).toContain("font-weight:800");
    expect(light).toContain("color:#1B1C1F");
    expect(dark).toContain("color:#F2F2EF");
  });

  it("swaps the light and dark headline and lockup with the scheme, one of each without styles", () => {
    const { html } = renderMail2(jerseyMail, JERSEY, CONFIG);
    const dark = mediaBlock(html, "(prefers-color-scheme: dark)");
    expect(dark).toContain(".light-only{display:none!important}");
    expect(dark).toContain(".dark-only{display:block!important}");
    expect(html).toContain('<meta name="color-scheme" content="light dark">');

    const unstyled = html.replace(/<style[\s\S]*?<\/style>/g, "");
    const images = [...unstyled.matchAll(/<img[^>]*>/g)].map((match) => match[0]);
    const shownWithoutStyles = images.filter((image) => !image.includes("display:none"));
    const named = (file: string) => shownWithoutStyles.filter((image) => image.includes(file));
    expect(named(asset.headline("bid-new", "light"))).toHaveLength(1);
    expect(named(asset.headline("bid-new", "dark"))).toHaveLength(0);
    expect(named(asset.lockup2("light"))).toHaveLength(1);
    expect(named(asset.lockup2("dark"))).toHaveLength(0);
  });

  it("carries the dark colours of the lock in the dark block", () => {
    const dark = mediaBlock(
      renderMail2(jerseyMail, JERSEY, CONFIG).html,
      "(prefers-color-scheme: dark)",
    );
    for (const colour of ["#121315", "#F2F2EF", "#9A9CA2", "#2B2D31", "#3A3C41"]) {
      expect(dark).toContain(colour);
    }
  });

  it("shows the lockup 30 high", () => {
    const { html } = renderMail2(jerseyMail, JERSEY, CONFIG);
    const lockup = html.match(/<img class="light-only"[^>]*alt="KitCollective"[^>]*>/)?.[0] ?? "";
    expect(lockup).toContain('height="30"');
  });

  it("uses the phone values at phone width", () => {
    const jersey = mediaBlock(renderMail2(jerseyMail, JERSEY, CONFIG).html, "(max-width:480px)");
    for (const rule of [
      ".head{padding:28px 20px 24px 20px!important}",
      ".hl-2{height:106px!important;width:auto!important}",
      ".supporting{font-size:17px!important;line-height:24px!important}",
      ".photo{height:330px!important}",
      ".body{padding:24px 20px 32px 20px!important}",
      ".jersey-name{font-size:20px!important;line-height:24px!important}",
      ".jersey-detail{font-size:15px!important;line-height:20px!important}",
      ".jersey-right{font-size:44px!important;line-height:42px!important}",
      ".footer{padding-left:20px!important;padding-right:20px!important}",
    ]) {
      expect(jersey).toContain(rule);
    }
    const code = mediaBlock(
      renderMail2(codeMail, { code: "482913" }, CONFIG).html,
      "(max-width:480px)",
    );
    expect(code).toContain(
      ".code{padding:22px 20px 8px 20px!important;font-size:112px!important;line-height:104px!important}",
    );
  });

  it("writes the code as live text in two groups with no character between them", () => {
    const { html, text } = renderMail2(codeMail, { code: "482913" }, CONFIG);
    expect(html).toMatch(/<span[^>]*>482<\/span><span[^>]*>913<\/span>/);
    expect(html).toContain("font-size:150px");
    expect(html).toContain("line-height:140px");
    expect(text).toContain("482913");
  });

  it("underlines a live amount, mutes a declined one and leaves a season plain", () => {
    const right = (
      value: NonNullable<ReturnType<NonNullable<typeof jerseyMail.jerseyRow>>["right"]>,
    ) =>
      renderMail2(
        { ...jerseyMail, jerseyRow: () => ({ name: "Arsenal", detail: "Hjemme", right: value }) },
        JERSEY,
        CONFIG,
      ).html;
    const live = right({ kind: "amount", text: "550 kr", state: "live" });
    expect(live).toContain("background:#EBD96A");
    expect(live).toMatch(/class="c-primary jersey-right"[^>]*white-space:nowrap/);
    const declined = right({ kind: "amount", text: "550 kr", state: "declined" });
    expect(declined).not.toContain("#EBD96A");
    expect(declined).toMatch(/class="c-secondary jersey-right"/);
    const season = right({ kind: "season", text: "11/12" });
    expect(season).not.toContain("#EBD96A");
    expect(season).toMatch(/class="c-primary jersey-right"[^>]*>11\/12</);
  });

  it("lets a long club name break instead of pushing the amount out of the row", () => {
    const { html } = renderMail2(
      jerseyMail,
      { ...JERSEY, club: "Borussia Mönchengladbach" },
      CONFIG,
    );
    const name = html.match(/<div class="c-primary jersey-name"[^>]*>/)?.[0] ?? "";
    expect(name).toContain("overflow-wrap:anywhere");
    expect(name).toContain("word-break:break-word");
  });

  it("renders each thing under the rail, in the HTML and the text body", () => {
    const labelled = renderMail2(
      withUnderRail({ kind: "largeText", label: "Ny e-mail", text: "n•••@gmail.com" }),
      null,
      CONFIG,
    );
    expect(visibleText(labelled.html)).toContain("Ny e-mail n•••@gmail.com");
    expect(labelled.html).toContain("font-weight:800");
    expect(labelled.text).toContain("Ny e-mail\nn•••@gmail.com");

    const message = renderMail2(
      withUnderRail({ kind: "largeText", text: "Er du stadig interesseret?" }),
      null,
      CONFIG,
    );
    expect(message.html).toContain("line-height:42px");
    expect(message.text).toContain("Er du stadig interesseret?");

    // @ts-expect-error no mail prints a price under the rail (decided 2026-12-01)
    const price: UnderRail = { kind: "price", price: "39 kr", sideLine: "pr. måned" };
    // @ts-expect-error mail 11 shows a bundled image, not a photo greyed on the server
    const grey: UnderRail = { kind: "greyPhoto", url: "https://img.test/grey.jpg", alt: "" };
    for (const gone of [price, grey]) {
      expect(() => renderMail2(withUnderRail(gone), null, CONFIG)).toThrow(/under the rail/);
    }

    const nothing = renderMail2(withUnderRail({ kind: "none" }), null, CONFIG);
    expect(nothing.html).toMatch(/<td class="rail"[^>]*>[^<]*<\/td><\/tr><tr><td class="footer/);
  });

  it("carries every part in the text body", () => {
    const { text } = renderMail2(jerseyMail, JERSEY, CONFIG);
    expect(text).toBe(
      [
        "Nyt bud på din trøje",
        "sofie.b har budt på din Arsenal.",
        "Arsenal\nHjemme, Henry 12, str. M\n550 kr",
        "Se buddet: https://app.test/bid?a=1&b=2",
        "Et bud er ikke et køb.",
        `Du får denne mail på grund af Arsenal.\n${LEGAL_SENDER_LINE}`,
      ].join("\n\n"),
    );
  });

  it("references no identity colour, mono face, board or edge image", () => {
    for (const { html } of [
      renderMail2(jerseyMail, JERSEY, CONFIG),
      renderMail2(codeMail, { code: "482913" }, CONFIG),
    ]) {
      expect(html).not.toMatch(/#00D4F5|#6B2FFF|#1F5EFF/i);
      expect(html).not.toMatch(/mono|Menlo|Consolas|Courier/i);
      expect(html).not.toMatch(/board-|edge-/);
      expect(html).not.toMatch(/lockup-(light|dark)\.v1/);
    }
  });

  it("escapes every caller-supplied string", () => {
    const hostile = "<b>\"x\"&'y'</b>";
    const escaped = "&lt;b&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/b&gt;";
    const everything: Mail2Definition<null> = {
      headline: "bid-new",
      subject: () => hostile,
      preheader: () => hostile,
      supportingLine: () => hostile,
      underRail: () => ({ kind: "photo", url: hostile, alt: hostile }),
      jerseyRow: () => ({
        crestUrl: hostile,
        name: hostile,
        detail: hostile,
        right: { kind: "amount", text: hostile, state: "live" },
      }),
      button: { label: hostile, target: () => hostile },
      mutedLine: () => hostile,
      reasonLine: () => hostile,
    };
    const { html } = renderMail2(everything, null, CONFIG);
    expect(html).not.toContain("<b>");
    expect(html.split(escaped).length - 1).toBe(13);
    for (const underRail of [
      { kind: "code", code: hostile },
      { kind: "largeText", text: hostile, label: hostile },
    ] satisfies UnderRail[]) {
      const page = renderMail2(withUnderRail(underRail), null, CONFIG).html;
      expect(page).not.toContain("<b>");
      expect(page).toContain(escaped);
    }
  });

  it("lays the column out from its width, so content cannot widen the mail", () => {
    const { html } = renderMail2(jerseyMail, JERSEY, CONFIG);
    expect(html).toMatch(
      /<table[^>]*width="600" style="width:100%;max-width:600px;table-layout:fixed;">/,
    );
  });

  it("loads the numeral face in a block of its own, hidden from Outlook for Windows", () => {
    const { html } = renderMail2(jerseyMail, JERSEY, CONFIG);
    expect(html).toContain(
      `<!--[if !mso]><!--><style>@font-face{font-family:'Saira Extra Condensed';font-style:normal;font-weight:800;src:url(${CONFIG.assetBaseUrl}/${asset.numeralFace()}) format('truetype')}</style><!--<![endif]-->`,
    );
    expect(mediaBlock(html, "(prefers-color-scheme: dark)")).not.toContain("@font-face");
  });

  it("names the drawn faces first and ends every stack in a system face", () => {
    const { html } = renderMail2(jerseyMail, JERSEY, CONFIG);
    const inline = html.replace(/<style[\s\S]*?<\/style>/g, "");
    const stacks = new Set(
      [...inline.matchAll(/font-family:([^;"]+)/g)].map((match) => (match[1] ?? "").trim()),
    );
    expect(stacks.size).toBeGreaterThanOrEqual(3);
    for (const stack of stacks) {
      expect(stack).toMatch(/^('Saira Extra Condensed'|Archivo|'IBM Plex Sans'),/);
      expect(stack).toMatch(/sans-serif$/);
    }
  });
});

describe("E-mail 2.0 headline images", () => {
  it("has a light and a dark file for each of the twelve headlines, in the manifest", () => {
    expect(HEADLINE_KEYS).toHaveLength(12);
    for (const key of HEADLINE_KEYS) {
      for (const scheme of ["light", "dark"] as const) {
        expect(EMAIL_ASSET_FILES).toContain(asset.headline(key, scheme));
      }
    }
  });

  it("holds each file at twice the shown size, opaque", async () => {
    for (const key of HEADLINE_KEYS) {
      const shown = headlineSize(key);
      expect(shown.height).toBe(HEADLINES[key].lines.length * 64 + HEADLINE_BLEED_TOP);
      for (const scheme of ["light", "dark"] as const) {
        const png = await readFile(path.join(ASSET_DIR, asset.headline(key, scheme)));
        expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
        expect({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }).toEqual({
          width: shown.width * 2,
          height: shown.height * 2,
        });
        // Colour type 6 and 4 carry an alpha channel; a palette file is opaque without a tRNS chunk.
        expect([4, 6]).not.toContain(png.readUInt8(25));
        expect(png.includes(Buffer.from("tRNS", "latin1"))).toBe(false);
      }
    }
  });
});

describe("E-mail 2.0 fixture pages", () => {
  it("knows the two skeleton fixtures: a jersey mail and a code mail", () => {
    expect(MAIL_2_FIXTURES.map((fixture) => fixture.name)).toEqual(
      expect.arrayContaining(["skeleton-jersey", "skeleton-code"]),
    );
  });

  it("writes each fixture as the mail itself and in light, dark and 375", () => {
    const pages = fixturePages(CONFIG);
    for (const name of ["skeleton-jersey", "skeleton-code"]) {
      for (const suffix of ["", ".light", ".dark", ".375"]) {
        expect(pages.map((page) => page.file)).toContain(`${name}${suffix}.html`);
      }
    }
    const page = (file: string) => pages.find((entry) => entry.file === file)?.html ?? "";
    expect(page("skeleton-jersey.html")).toContain("@media (prefers-color-scheme: dark)");
    expect(page("skeleton-jersey.dark.html")).not.toContain("prefers-color-scheme");
    expect(page("skeleton-jersey.dark.html")).toContain(".dark-only{display:block!important}");
    expect(page("skeleton-jersey.light.html")).not.toContain("prefers-color-scheme");
    expect(page("skeleton-jersey.light.html")).toContain("@media not all{");
    expect(page("skeleton-code.375.html")).toMatch(/<iframe[^>]*width="375"/);
    expect(page("skeleton-code.html")).toContain("482");
  });
});

describe("E-mail 2.0 assets over HTTP", () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [EmailAssetsController],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (file: string) => app.inject({ method: "GET", url: `/v1/email/assets/${file}` });

  it("serves a headline and the 2.0 lockup as immutable PNGs", async () => {
    for (const file of [asset.headline("wish-match", "dark"), asset.lockup2("light")]) {
      const response = await get(file);
      expect(response.statusCode).toBe(200);
      expect(response.headers["content-type"]).toContain("image/png");
      expect(response.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
    }
  });

  it("serves the numeral face as a font any mail client may load", async () => {
    const response = await get(asset.numeralFace());
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("font/ttf");
    expect(response.headers["access-control-allow-origin"]).toBe("*");
    expect(response.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
  });
});
