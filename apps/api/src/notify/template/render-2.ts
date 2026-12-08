import { asset, type SchemeName } from "../assets.js";
import { type EmailConfig, readEmailConfig } from "../email-config.js";
import { esc } from "./escape.js";
import {
  HEADLINE_BLEED_TOP,
  HEADLINE_PHONE_LINE_HEIGHT,
  HEADLINE_SIZE,
  HEADLINES,
  type HeadlineKey,
  headlineSize,
  headlineText,
} from "./headlines.js";
import {
  BODY,
  BUTTON,
  CODE,
  DARK_2,
  FONT_COPY,
  FONT_DISPLAY,
  FONT_NUMERAL,
  FOOTER,
  HEAD,
  JERSEY_ROW,
  LARGE_NUMERAL,
  LARGE_TEXT,
  LIGHT_2,
  LOAD_NUMERAL_FACE,
  LOCKUP_HEIGHT,
  MUTED,
  PHONE_BREAKPOINT,
  PHOTO,
  RAIL_HEIGHT,
  SIDE,
  SUPPORTING,
  WIDTH_2,
} from "./tokens-2.js";
import type { PartOutput, RenderedMail } from "./types.js";
import type { JerseyRow, Mail2Definition, UnderRail } from "./types-2.js";

const TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';
const FLUID = `width:100%;max-width:${WIDTH_2}px;`;
/**
 * The one column is laid out from the table's width, never from its content: a blocked photo or
 * a long word cannot widen the mail.
 */
const COLUMN = `${FLUID}table-layout:fixed;`;
const IMG = "display:block;border:0;outline:none;text-decoration:none;";
/** Lets a word longer than its line break, so a long name or handle never widens the mail. */
const WRAP = "word-break:break-word;overflow-wrap:anywhere;";
/** The lockup file is 291 × 56; shown at the locked height. */
const LOCKUP_WIDTH = Math.round((LOCKUP_HEIGHT * 291) / 56);
const PHONE_SCALE = HEADLINE_PHONE_LINE_HEIGHT / HEADLINE_SIZE.lineHeight;
const PHONE_BLEED_TOP = Math.round(HEADLINE_BLEED_TOP * PHONE_SCALE);

const sized = (size: { fontSize: number; lineHeight: number }) =>
  `font-size:${size.fontSize}px;line-height:${size.lineHeight}px;`;
const important = (size: { fontSize: number; lineHeight: number }) =>
  `font-size:${size.fontSize}px!important;line-height:${size.lineHeight}px!important`;

/**
 * Light and dark art are both in the mail and the dark block swaps which one shows. The dark one
 * is hidden inline, so a client that drops the style block shows only the light one. The alt text
 * is styled per scheme: it is what a collector reads when images are blocked.
 */
function themedImage(
  file: (scheme: SchemeName) => string,
  attrs: { base: string; alt: string; width: number; height: number; className?: string },
  altStyle: (scheme: SchemeName) => string,
): string {
  const one = (scheme: SchemeName) => {
    const hidden = scheme === "dark" ? "display:none;mso-hide:all;" : "";
    const className = `${scheme}-only${attrs.className ? ` ${attrs.className}` : ""}`;
    return `<img class="${className}" src="${esc(`${attrs.base}/${file(scheme)}`)}" width="${attrs.width}" height="${attrs.height}" alt="${esc(attrs.alt)}" style="${IMG}width:${attrs.width}px;max-width:100%;height:auto;${altStyle(scheme)}${hidden}">`;
  };
  return one("light") + one("dark");
}

const ink = (scheme: SchemeName) => (scheme === "light" ? LIGHT_2 : DARK_2).ink;

function lockup(base: string): string {
  return themedImage(
    asset.lockup2,
    { base, alt: "KitCollective", width: LOCKUP_WIDTH, height: LOCKUP_HEIGHT },
    (scheme) =>
      `font-family:${FONT_DISPLAY};font-size:21px;line-height:${LOCKUP_HEIGHT}px;font-weight:800;color:${ink(scheme)};`,
  );
}

function headline(base: string, key: HeadlineKey): string {
  const lines = HEADLINES[key].lines.length;
  return themedImage(
    (scheme) => asset.headline(key, scheme),
    { base, alt: headlineText(key), ...headlineSize(key), className: `hl hl-${lines}` },
    (scheme) =>
      `font-family:${FONT_NUMERAL};font-size:34px;line-height:38px;font-weight:800;text-transform:uppercase;color:${ink(scheme)};`,
  );
}

function stylesheet(base: string): string {
  const phoneHeadline = [1, 2]
    .map(
      (lines) =>
        `.hl-${lines}{height:${lines * HEADLINE_PHONE_LINE_HEIGHT + PHONE_BLEED_TOP}px!important;width:auto!important}`,
    )
    .join("\n");
  const face = LOAD_NUMERAL_FACE
    ? `<!--[if !mso]><!--><style>@font-face{font-family:'Saira Extra Condensed';font-style:normal;font-weight:800;src:url(${esc(`${base}/${asset.numeralFace()}`)}) format('truetype')}</style><!--<![endif]-->`
    : "";
  // The face sits in a block of its own: a client that rejects it keeps the dark and phone rules.
  // Outlook for Windows never sees it: there a declared web face turns its text into Times.
  return `${face}<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
.dark-only{display:none}
@media (prefers-color-scheme: dark){
.bg-ground{background:${DARK_2.ground}!important}
.c-primary{color:${DARK_2.ink}!important}
.c-secondary{color:${DARK_2.secondary}!important}
.rail{background:${DARK_2.rail}!important}
.hairline{border-color:${DARK_2.hairline}!important}
.btn{background:${DARK_2.buttonFill}!important}
.btn-link{color:${DARK_2.buttonLabel}!important}
.light-only{display:none!important}
.dark-only{display:block!important}
}
@media (max-width:${PHONE_BREAKPOINT}px){
.head{padding:${HEAD.phone.top}px ${SIDE.phone}px ${HEAD.phone.bottom}px ${SIDE.phone}px!important}
.hl-gap{padding-top:${HEAD.gapAfterLockup - PHONE_BLEED_TOP}px!important}
${phoneHeadline}
.supporting{${important(SUPPORTING.phone)}}
.side{padding-left:${SIDE.phone}px!important;padding-right:${SIDE.phone}px!important}
.photo{height:${PHOTO.phone.height}px!important}
.code{padding:${CODE.padding.phone.top}px ${SIDE.phone}px ${CODE.padding.phone.bottom}px ${SIDE.phone}px!important;${important(LARGE_NUMERAL.phone)}}
.body{padding:${BODY.phone.top}px ${SIDE.phone}px ${BODY.phone.bottom}px ${SIDE.phone}px!important}
.jersey-name{${important(JERSEY_ROW.name.phone)}}
.jersey-detail{${important(JERSEY_ROW.detail.phone)}}
.jersey-right{${important(JERSEY_ROW.right.phone)}}
.footer{padding-left:${SIDE.phone}px!important;padding-right:${SIDE.phone}px!important}
}</style>`;
}

function photo(url: string, alt: string): string {
  const size = PHOTO.wide;
  return `<img class="c-secondary photo" src="${esc(url)}" width="${size.width}" height="${size.height}" alt="${esc(alt)}" style="${IMG}${FLUID}height:${size.height}px;object-fit:cover;object-position:50% 0;font-family:${FONT_COPY};${sized(MUTED)}color:${LIGHT_2.secondary};">`;
}

/** The code as two groups of three. The gap is spacing, so a copy gives six digits. */
function codeGroups(code: string): string {
  if (code.length !== 6) {
    return `<span style="display:inline-block;">${esc(code)}</span>`;
  }
  return `<span style="display:inline-block;margin-right:${CODE.groupGap};">${esc(code.slice(0, 3))}</span><span style="display:inline-block;">${esc(code.slice(3))}</span>`;
}

/** The row under the rail, or nothing. A photo has no line in the text body. */
function underRailRow(thing: UnderRail): PartOutput | undefined {
  const numeral = `font-family:${FONT_NUMERAL};${sized(LARGE_NUMERAL.wide)}font-weight:800;color:${LIGHT_2.ink};`;
  switch (thing.kind) {
    case "none":
      return undefined;
    case "photo":
      return { html: `<td>${photo(thing.url, thing.alt)}</td>`, text: "" };
    case "code":
      return {
        html: `<td class="c-primary code" style="padding:${CODE.padding.wide.top}px ${SIDE.wide}px ${CODE.padding.wide.bottom}px ${SIDE.wide}px;${numeral}letter-spacing:${CODE.tracking};">${codeGroups(thing.code)}</td>`,
        text: thing.code,
      };
    case "largeText": {
      const style = thing.label === undefined ? LARGE_TEXT.plain : LARGE_TEXT.labelled;
      const label =
        thing.label === undefined
          ? ""
          : `<div class="c-secondary" style="padding-bottom:${LARGE_TEXT.label.gap}px;font-family:${FONT_COPY};${sized(LARGE_TEXT.label)}color:${LIGHT_2.secondary};">${esc(thing.label)}</div>`;
      return {
        html: `<td class="side" style="padding:${style.paddingTop}px ${SIDE.wide}px ${LARGE_TEXT.paddingBottom}px ${SIDE.wide}px;">${label}<div class="c-primary" style="font-family:${FONT_DISPLAY};font-size:${LARGE_TEXT.fontSize}px;line-height:${style.lineHeight}px;font-weight:${style.weight};letter-spacing:${LARGE_TEXT.tracking};${WRAP}color:${LIGHT_2.ink};">${esc(thing.text)}</div></td>`,
        text: thing.label === undefined ? thing.text : `${thing.label}\n${thing.text}`,
      };
    }
    default: {
      const unsupported: never = thing;
      throw new Error(`Unsupported thing under the rail: ${JSON.stringify(unsupported)}`);
    }
  }
}

function jerseyRight(right: NonNullable<JerseyRow["right"]>): string {
  const declined = right.kind === "amount" && right.state === "declined";
  const tone = declined ? "secondary" : "primary";
  const value = `<tr><td class="c-${tone} jersey-right" style="font-family:${FONT_NUMERAL};${sized(JERSEY_ROW.right.wide)}font-weight:800;white-space:nowrap;color:${declined ? LIGHT_2.secondary : LIGHT_2.ink};">${esc(right.text)}</td></tr>`;
  const { height, gap } = JERSEY_ROW.underline;
  // The `attention` line marks a bid that is live or accepted, and is as wide as the amount.
  const underline =
    right.kind === "amount" && right.state === "live"
      ? `<tr><td height="${gap}" style="height:${gap}px;font-size:0;line-height:0;">&nbsp;</td></tr><tr><td bgcolor="${LIGHT_2.attention}" height="${height}" style="height:${height}px;font-size:0;line-height:0;background:${LIGHT_2.attention};">&nbsp;</td></tr>`
      : "";
  return `<td valign="middle" align="right" style="padding-left:${JERSEY_ROW.gap}px;"><table ${TABLE} align="right">${value}${underline}</table></td>`;
}

function jerseyRowBlock(row: JerseyRow): PartOutput {
  const { crest } = JERSEY_ROW;
  const crestCell = row.crestUrl
    ? `<td valign="middle" width="${crest}" style="width:${crest}px;padding-right:${JERSEY_ROW.gap}px;"><img src="${esc(row.crestUrl)}" width="${crest}" height="${crest}" alt="" style="${IMG}width:${crest}px;height:${crest}px;object-fit:contain;"></td>`
    : "";
  const facts = `<td valign="middle"><div class="c-primary jersey-name" style="font-family:${FONT_DISPLAY};${sized(JERSEY_ROW.name.wide)}font-weight:800;${WRAP}color:${LIGHT_2.ink};">${esc(row.name)}</div><div class="c-secondary jersey-detail" style="font-family:${FONT_COPY};${sized(JERSEY_ROW.detail.wide)}${WRAP}color:${LIGHT_2.secondary};">${esc(row.detail)}</div></td>`;
  return {
    html: `<table ${TABLE} width="100%"><tr>${crestCell}${facts}${row.right ? jerseyRight(row.right) : ""}</tr></table>`,
    text: [row.name, row.detail, row.right?.text].filter(Boolean).join("\n"),
  };
}

/** Full width, 58 high. A table cell button, so a client without `border-radius` still paints it. */
function buttonBlock(label: string, url: string, linkAttribute = ""): PartOutput {
  return {
    html: `<table ${TABLE} width="100%"><tr><td class="btn" align="center" bgcolor="${LIGHT_2.buttonFill}" height="${BUTTON.height}" style="height:${BUTTON.height}px;background:${LIGHT_2.buttonFill};border-radius:${BUTTON.radius}px;"><a class="btn-link"${linkAttribute} href="${esc(url)}" style="display:block;line-height:${BUTTON.height}px;font-family:${FONT_COPY};font-size:${BUTTON.fontSize}px;font-weight:${BUTTON.weight};color:${LIGHT_2.buttonLabel};text-decoration:none;">${esc(label)}</a></td></tr></table>`,
    text: `${label}: ${url}`,
  };
}

function mutedBlock(line: string): PartOutput {
  return {
    html: `<div class="c-secondary muted" style="font-family:${FONT_COPY};${sized(MUTED)}${WRAP}color:${LIGHT_2.secondary};">${esc(line)}</div>`,
    text: line,
  };
}

function railRow(): string {
  return `<tr><td class="rail" bgcolor="${LIGHT_2.rail}" height="${RAIL_HEIGHT}" style="height:${RAIL_HEIGHT}px;font-size:0;line-height:0;background:${LIGHT_2.rail};">&nbsp;</td></tr>`;
}

function bodyRow(blocks: PartOutput[]): string {
  const rows = blocks
    .map(
      (block, index) =>
        `<tr><td${index > 0 ? ` style="padding-top:${BODY.gap}px;"` : ""}>${block.html}</td></tr>`,
    )
    .join("");
  return `<tr><td class="body" style="padding:${BODY.wide.top}px ${SIDE.wide}px ${BODY.wide.bottom}px ${SIDE.wide}px;"><table ${TABLE} width="100%">${rows}</table></td></tr>`;
}

function documentShell(base: string, subject: string, preheader: string, rows: string): string {
  return `<!doctype html>
<html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(subject)}</title>${stylesheet(base)}</head><body class="bg-ground" style="margin:0;padding:0;background:${LIGHT_2.ground};"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;opacity:0;">${esc(preheader)}${"&nbsp;&zwnj;".repeat(40)}</div><table class="bg-ground" ${TABLE} width="100%" bgcolor="${LIGHT_2.ground}" style="background:${LIGHT_2.ground};"><tr><td align="center"><table ${TABLE} width="${WIDTH_2}" style="${COLUMN}">${rows}</table></td></tr></table></body></html>`;
}

/** The legal sender line is this one word: no company name, address or CVR (decided 2026-12-01). */
export const LEGAL_SENDER_LINE = "KitCollective";

/**
 * Renders one E-mail 2.0 mail from its definition: Head (lockup, headline image, supporting
 * line), the rail, the one thing under it, Body (jersey row, button, muted line) and Footer
 * (reason line, legal sender line). Adding a mail kind never touches this file.
 */
export function renderMail2<D>(
  definition: Mail2Definition<D>,
  data: D,
  config: EmailConfig = readEmailConfig(),
): RenderedMail {
  if (!Object.hasOwn(HEADLINES, definition.headline)) {
    throw new Error(`Unknown headline key: ${String(definition.headline)}`);
  }
  const subject = definition.subject(data);
  const preheader = definition.preheader(data);
  const supporting = definition.supportingLine(data);
  const underRail = underRailRow(definition.underRail(data));
  const muted = definition.mutedLine?.(data);
  const { reasonLine } = definition;
  const reason = typeof reasonLine === "function" ? reasonLine(data) : reasonLine;
  const base = config.assetBaseUrl;

  const blocks: PartOutput[] = [];
  if (definition.jerseyRow) {
    blocks.push(jerseyRowBlock(definition.jerseyRow(data)));
  }
  if (definition.button) {
    blocks.push(buttonBlock(definition.button.label, definition.button.target(data)));
  }
  if (muted) {
    blocks.push(mutedBlock(muted));
  }

  const head = `<tr><td class="head" style="padding:${HEAD.wide.top}px ${SIDE.wide}px ${HEAD.wide.bottom}px ${SIDE.wide}px;">${lockup(base)}<div class="hl-gap" style="padding-top:${HEAD.gapAfterLockup - HEADLINE_BLEED_TOP}px;">${headline(base, definition.headline)}</div><div class="c-secondary supporting" style="padding-top:${HEAD.gapAfterHeadline}px;font-family:${FONT_COPY};${sized(SUPPORTING.wide)}${WRAP}color:${LIGHT_2.secondary};">${esc(supporting)}</div></td></tr>`;
  const under = underRail ? `<tr>${underRail.html}</tr>` : "";
  const body = blocks.length > 0 ? bodyRow(blocks) : "";
  const footerLine = `font-family:${FONT_COPY};${sized(FOOTER)}color:${LIGHT_2.secondary};`;
  // The support address, only when `MAIL_REPLY_TO` is set. A plain mailto link that takes its
  // colour from the scheme class, so the dark block recolours it with the rest of the footer.
  const supportLine = config.replyTo
    ? `<div style="padding-top:${FOOTER.gap}px;${footerLine}"><a class="c-secondary" href="mailto:${esc(config.replyTo)}" style="color:${LIGHT_2.secondary};text-decoration:underline;">${esc(config.replyTo)}</a></div>`
    : "";
  const footer = `<tr><td class="footer hairline" style="border-top:1px solid ${LIGHT_2.hairline};padding:${FOOTER.top}px ${SIDE.wide}px ${FOOTER.bottom}px ${SIDE.wide}px;"><div class="c-secondary" style="${footerLine}">${esc(reason)}</div><div class="c-secondary" style="padding-top:${FOOTER.gap}px;${footerLine}">${esc(LEGAL_SENDER_LINE)}</div>${supportLine}</td></tr>`;

  const html = documentShell(
    base,
    subject,
    preheader,
    `${head}${railRow()}${under}${body}${footer}`,
  );

  const text = [
    headlineText(definition.headline),
    supporting,
    underRail?.text,
    ...blocks.map((block) => block.text),
    [reason, LEGAL_SENDER_LINE, config.replyTo].filter(Boolean).join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");

  return { subject, preheader, html, text };
}

/** A mail made of running text and one button: no headline, no jersey, no Collector. */
export type PlainMail = {
  subject: string;
  preheader: string;
  paragraphs: readonly string[];
  button: { label: string; url: string };
  mutedLine: string;
  /** Follows the configured legal line in the footer. */
  footerLink: { label: string; url: string };
};

/** Tells SES to leave a link as written, also where a configuration set would track clicks. */
const NO_CLICK_TRACKING = " ses:no-track";

/**
 * The 2.0 lockup, rail, button and colours around running text, for a mail to someone who is not
 * a Collector. The footer is the configured legal line (`EMAIL_LEGAL_LINE`) and one link. The only
 * images are the lockup files, the same for every recipient.
 */
export function renderPlainMail(
  mail: PlainMail,
  config: EmailConfig = readEmailConfig(),
): RenderedMail {
  const base = config.assetBaseUrl;
  const paragraph = (line: string): PartOutput => ({
    html: `<div class="c-primary" style="font-family:${FONT_COPY};${sized(SUPPORTING.wide)}${WRAP}color:${LIGHT_2.ink};">${esc(line)}</div>`,
    text: line,
  });
  const blocks = [
    ...mail.paragraphs.map(paragraph),
    buttonBlock(mail.button.label, mail.button.url, NO_CLICK_TRACKING),
    mutedBlock(mail.mutedLine),
  ];
  const { footerLink } = mail;
  const head = `<tr><td class="head" style="padding:${HEAD.wide.top}px ${SIDE.wide}px ${HEAD.wide.bottom}px ${SIDE.wide}px;">${lockup(base)}</td></tr>`;
  const footer = `<tr><td class="footer hairline" style="border-top:1px solid ${LIGHT_2.hairline};padding:${FOOTER.top}px ${SIDE.wide}px ${FOOTER.bottom}px ${SIDE.wide}px;"><div class="c-secondary" style="font-family:${FONT_COPY};${sized(FOOTER)}${WRAP}color:${LIGHT_2.secondary};">${esc(config.legalLine)} · <a class="c-secondary"${NO_CLICK_TRACKING} href="${esc(footerLink.url)}" style="color:${LIGHT_2.secondary};text-decoration:underline;">${esc(footerLink.label)}</a></div></td></tr>`;
  return {
    subject: mail.subject,
    preheader: mail.preheader,
    html: documentShell(
      base,
      mail.subject,
      mail.preheader,
      `${head}${railRow()}${bodyRow(blocks)}${footer}`,
    ),
    text: [
      ...blocks.map((block) => block.text),
      `${config.legalLine} · ${footerLink.label}: ${footerLink.url}`,
    ].join("\n\n"),
  };
}
