import { createRequire } from "node:module";
import { type CollectionJersey } from "@kit/api-contract";
import { JERSEY_SIZE_LABELS_DA, KIT_TYPE_LABELS_DA } from "@kit/domain";
import PDFDocument from "pdfkit";

/**
 * The Collector's own jerseys as a file to keep, for example for an insurer. The file's words
 * are Danish; the app language is Danish only until ticket 34.
 */

const HEADINGS = [
  "Hold",
  "Sæson",
  "Type",
  "Spiller",
  "Nummer",
  "Størrelse",
  "Stand",
  "Signeret",
  "Privat",
  "Noter",
];

const teamOf = (jersey: CollectionJersey) => jersey.clubLabel ?? jersey.nationalTeamLabel ?? "";

const yesNo = (value: boolean) => (value ? "Ja" : "Nej");

/** A value a spreadsheet would run as a formula is written as text instead. */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Semicolons and a byte order mark, so a Danish spreadsheet opens it in columns with æ, ø, å. */
export function collectionCsv(jerseys: CollectionJersey[]): Buffer {
  const rows = jerseys.map((jersey) => [
    teamOf(jersey),
    jersey.seasonLabel,
    KIT_TYPE_LABELS_DA[jersey.type],
    jersey.playerLabel ?? "",
    jersey.playerNumber == null ? "" : String(jersey.playerNumber),
    JERSEY_SIZE_LABELS_DA[jersey.size],
    String(jersey.condition),
    yesNo(jersey.signed === true),
    yesNo(jersey.private),
    jersey.notes ?? "",
  ]);
  const lines = [HEADINGS, ...rows].map((row) => row.map(cell).join(";"));
  return Buffer.from(`﻿${lines.join("\r\n")}\r\n`, "utf8");
}

const require = createRequire(import.meta.url);
const FONTS = {
  body: require.resolve("@expo-google-fonts/ibm-plex-sans/400Regular/IBMPlexSans_400Regular.ttf"),
  strong: require.resolve(
    "@expo-google-fonts/ibm-plex-sans/600SemiBold/IBMPlexSans_600SemiBold.ttf",
  ),
  title: require.resolve(
    "@expo-google-fonts/saira-extra-condensed/800ExtraBold/SairaExtraCondensed_800ExtraBold.ttf",
  ),
};

const MARGIN = 40;
const ROW_HEIGHT = 84;
const THUMB = { width: 56, height: 70 };
const FACTS_WIDTH = 80;
const INK = "#1B1C1F";
const MUTED = "#62646A";
const LINE = "#E2E2DE";

export type CollectionPdfInput = {
  handle: string;
  createdAt: Date;
  jerseys: CollectionJersey[];
  /** A JPEG of the jersey's front, or null when it cannot be read. */
  thumbnail: (jersey: CollectionJersey) => Promise<Buffer | null>;
};

/** One row per jersey with its photo, one jersey photo read at a time. */
export async function collectionPdf(input: CollectionPdfInput): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: MARGIN });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  doc.registerFont("body", FONTS.body);
  doc.registerFont("strong", FONTS.strong);
  doc.registerFont("title", FONTS.title);

  const right = doc.page.width - MARGIN;
  const bottom = doc.page.height - MARGIN;
  const date = new Intl.DateTimeFormat("da-DK", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Copenhagen",
  }).format(input.createdAt);

  doc.font("title").fontSize(28).fillColor(INK);
  doc.text(input.handle.toUpperCase(), MARGIN, MARGIN, { lineBreak: false });
  doc.font("body").fontSize(10).fillColor(MUTED);
  doc.text(date, MARGIN, MARGIN + 14, { width: right - MARGIN, align: "right" });
  let top = MARGIN + 44;
  doc.moveTo(MARGIN, top).lineTo(right, top).lineWidth(1.5).strokeColor(INK).stroke();

  const textLeft = MARGIN + THUMB.width + 12;
  const textWidth = right - FACTS_WIDTH - textLeft;
  const oneLine = { width: textWidth, height: 16, ellipsis: true };

  for (const jersey of input.jerseys) {
    if (top + ROW_HEIGHT > bottom) {
      doc.addPage();
      top = MARGIN;
    }
    const image = await input.thumbnail(jersey);
    if (image) {
      doc.image(image, MARGIN, top + 7, { cover: [THUMB.width, THUMB.height] });
    }

    const player = [jersey.playerLabel, jersey.playerNumber].filter((part) => part != null);
    const details = [KIT_TYPE_LABELS_DA[jersey.type], ...(jersey.signed ? ["Signeret"] : [])];
    doc.font("strong").fontSize(12).fillColor(INK);
    doc.text(`${teamOf(jersey)} ${jersey.seasonLabel}`, textLeft, top + 18, oneLine);
    doc.font("body").fontSize(10).fillColor(MUTED);
    if (player.length > 0) {
      doc.text(player.join(" "), textLeft, top + 36, oneLine);
    }
    doc.text(details.join(" · "), textLeft, top + (player.length > 0 ? 51 : 36), oneLine);
    const facts = `Str. ${JERSEY_SIZE_LABELS_DA[jersey.size]}\nStand ${jersey.condition}`;
    doc.text(facts, right - FACTS_WIDTH, top + 18, { width: FACTS_WIDTH, align: "right" });

    top += ROW_HEIGHT;
    doc.moveTo(MARGIN, top).lineTo(right, top).lineWidth(0.5).strokeColor(LINE).stroke();
  }

  doc.end();
  return done;
}
