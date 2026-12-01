import type { EmailConfig } from "../email-config.js";
import { esc } from "./escape.js";
import { renderMail2 } from "./render-2.js";
import { PHOTO } from "./tokens-2.js";
import type { RenderedMail } from "./types.js";
import type { Mail2Definition } from "./types-2.js";

/** Where the fixture script puts its drawn sample photo and crest, beside the pages. */
export type FixtureSamples = { photoUrl: string; crestUrl: string };
const SAMPLES: FixtureSamples = { photoUrl: "sample/jersey.jpg", crestUrl: "sample/crest.png" };

type Fixture = {
  name: string;
  render: (config: EmailConfig, samples: FixtureSamples) => RenderedMail;
};

type JerseyFixture = { handle: string; club: string; season: string; amount: string };

/**
 * The skeleton's own jersey mail. Its lines are the sample texts of Paper `2.0 / 05 Nyt bud`, so
 * the page can be held beside the board. It is a fixture, not mail 05: no mail kind uses it.
 */
const skeletonJersey = (samples: FixtureSamples): Mail2Definition<JerseyFixture> => ({
  headline: "bid-new",
  subject: () => "Nyt bud på din trøje",
  preheader: () => "Fixture: jersey mail",
  supportingLine: ({ handle, club, season }) => `${handle} har budt på din ${club} ${season}.`,
  underRail: ({ club, season }) => ({
    kind: "photo",
    url: samples.photoUrl,
    alt: `${club} ${season}`,
  }),
  jerseyRow: ({ club, amount }) => ({
    crestUrl: samples.crestUrl,
    name: club,
    detail: "Hjemme, Henry 12, str. M",
    right: { kind: "amount", text: amount, state: "live" },
  }),
  button: { label: "Se buddet", target: () => "https://example.test/fixture" },
  mutedLine: ({ handle }) =>
    `Du kan acceptere, afvise eller skrive til ${handle} i Indbakke. Et bud er ikke et køb.`,
  reasonLine:
    "Du får denne mail, fordi mail om nye bud og svar er slået til. Slå fra under Notifikationer.",
});

/** The skeleton's own code mail, with the sample texts of Paper `2.0 / 01 Din kode`. */
const skeletonCode: Mail2Definition<{ code: string }> = {
  headline: "login-code",
  subject: ({ code }) => `${code} er din kode`,
  preheader: () => "Fixture: code mail",
  supportingLine: () => "Skriv den i appen. Den gælder i 10 minutter.",
  underRail: ({ code }) => ({ kind: "code", code }),
  mutedLine: () =>
    "Har du ikke bedt om en kode, kan du se bort fra mailen. Ingen kan logge ind uden den.",
  reasonLine: "Du får denne mail, fordi nogen bad om en kode til denne adresse.",
};

/**
 * Every 2.0 mail with fixed data. Tickets 02 to 05 add their mails here; the fixture script
 * writes whatever this list holds.
 */
export const MAIL_2_FIXTURES: readonly Fixture[] = [
  {
    name: "skeleton-jersey",
    render: (config, samples) =>
      renderMail2(
        skeletonJersey(samples),
        { handle: "sofie.b", club: "Arsenal", season: "11/12", amount: "550 kr" },
        config,
      ),
  },
  {
    name: "skeleton-code",
    render: (config) => renderMail2(skeletonCode, { code: "482913" }, config),
  },
  {
    // The longest values the jersey row must hold: club, handle (30 characters) and amount.
    name: "skeleton-jersey-long",
    render: (config, samples) =>
      renderMail2(
        skeletonJersey(samples),
        {
          handle: "en_samler_med_et_langt_navn_30",
          club: "Borussia Mönchengladbach",
          season: "11/12",
          amount: "12500 kr",
        },
        config,
      ),
  },
];

const DARK_QUERY = "@media (prefers-color-scheme: dark)";

/** The same mail with the scheme pinned, so a browser shows it whatever the system is set to. */
function pinScheme(html: string, scheme: "light" | "dark"): string {
  return html
    .replaceAll(DARK_QUERY, scheme === "dark" ? "@media all" : "@media not all")
    .replaceAll("light dark", scheme);
}

function phoneFrame(title: string, html: string): string {
  return `<!doctype html>
<html lang="da"><head><meta charset="utf-8"><title>${esc(title)}</title></head><body style="margin:0;padding:24px;background:#8A8C92;"><iframe title="${esc(title)}" width="${PHOTO.phone.width}" height="900" style="display:block;margin:0 auto;border:0;background:#FFFFFF;" srcdoc="${esc(html)}"></iframe></body></html>`;
}

/**
 * The pages the fixture script writes: each mail as it is sent (to paste into a mail client),
 * pinned to light and to dark, and at 375 in both.
 */
export function fixturePages(
  config: EmailConfig,
  samples: FixtureSamples = SAMPLES,
): { file: string; html: string }[] {
  return MAIL_2_FIXTURES.flatMap(({ name, render }) => {
    const { html } = render(config, samples);
    const light = pinScheme(html, "light");
    const dark = pinScheme(html, "dark");
    return [
      { file: `${name}.html`, html },
      { file: `${name}.light.html`, html: light },
      { file: `${name}.dark.html`, html: dark },
      { file: `${name}.375.html`, html: phoneFrame(`${name} 375`, light) },
      { file: `${name}.375.dark.html`, html: phoneFrame(`${name} 375 dark`, dark) },
    ];
  });
}
