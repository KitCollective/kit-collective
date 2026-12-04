import sharp from "sharp";

/**
 * Long edge of the photo a grouping call is shown. Grouping compares colour, pattern and shape,
 * which a small photo carries; the upload is larger because reading a shirt needs its text.
 */
export const GROUPING_MODEL_MAX_EDGE = 384;

/** An uploaded photo made small for a grouping call; the upload itself when it cannot be read. */
export async function groupingThumbFromUpload(bytes: Uint8Array): Promise<Uint8Array> {
  try {
    const out = await sharp(Buffer.from(bytes))
      .rotate()
      .resize({
        width: GROUPING_MODEL_MAX_EDGE,
        height: GROUPING_MODEL_MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 80 })
      .toBuffer();
    return new Uint8Array(out);
  } catch {
    return bytes;
  }
}
