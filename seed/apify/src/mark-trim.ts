import sharp from "sharp";

/** Padding kept around the trimmed mark, as a share of its longest side. */
export const MARK_TRIM_PADDING_RATIO = 0.02;

const TRIMMABLE_FORMATS = new Set(["png", "webp"]);

export type MarkTrimSkipReason =
  | "unreadable"
  | "unsupported_format"
  | "no_alpha"
  | "fully_transparent"
  | "no_margin";

export interface MarkSize {
  width: number;
  height: number;
}

export type MarkTrimResult =
  | { kind: "trimmed"; bytes: Uint8Array; before: MarkSize; after: MarkSize }
  | { kind: "skipped"; reason: MarkTrimSkipReason; before?: MarkSize };

interface AlphaBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Smallest box holding every pixel with alpha above 0, or undefined when there is none. */
function opaqueBox(pixels: Buffer, size: MarkSize, channels: number): AlphaBox | undefined {
  let minX = size.width;
  let minY = size.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < size.height; y += 1) {
    const row = y * size.width * channels;
    for (let x = 0; x < size.width; x += 1) {
      if (pixels[row + x * channels + channels - 1] !== 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) {
    return undefined;
  }
  return { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/**
 * Trims the fully transparent margin of a mark (Club, NationalTeam, League, honour) so it
 * fills its Crest box like every other mark, then pads it evenly by
 * MARK_TRIM_PADDING_RATIO of its longest side. The format stays the same. Images without
 * alpha, without margin or with nothing visible are left as they are.
 */
export async function trimMark(bytes: Uint8Array): Promise<MarkTrimResult> {
  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(bytes).metadata();
  } catch {
    return { kind: "skipped", reason: "unreadable" };
  }
  if (!metadata.width || !metadata.height || !metadata.format) {
    return { kind: "skipped", reason: "unreadable" };
  }
  const before = { width: metadata.width, height: metadata.height };
  if (!TRIMMABLE_FORMATS.has(metadata.format) || (metadata.pages ?? 1) > 1) {
    return { kind: "skipped", reason: "unsupported_format", before };
  }
  if (!metadata.hasAlpha) {
    return { kind: "skipped", reason: "no_alpha", before };
  }

  const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
  const box = opaqueBox(data, before, info.channels);
  if (!box) {
    return { kind: "skipped", reason: "fully_transparent", before };
  }
  const padding = Math.round(Math.max(box.width, box.height) * MARK_TRIM_PADDING_RATIO);
  const after = { width: box.width + 2 * padding, height: box.height + 2 * padding };
  if (after.width >= before.width && after.height >= before.height) {
    return { kind: "skipped", reason: "no_margin", before };
  }

  const trimmed = await sharp(bytes)
    .extract(box)
    .extend({
      top: padding,
      bottom: padding,
      left: padding,
      right: padding,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .toFormat(metadata.format === "webp" ? "webp" : "png")
    .toBuffer();
  return { kind: "trimmed", bytes: new Uint8Array(trimmed), before, after };
}

/** The bytes to store for a mark: trimmed when there is a margin to trim, else unchanged. */
export async function markBytesToStore(bytes: Uint8Array): Promise<Uint8Array> {
  const result = await trimMark(bytes);
  return result.kind === "trimmed" ? result.bytes : bytes;
}
