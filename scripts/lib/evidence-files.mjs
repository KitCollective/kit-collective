/**
 * File rules for screen evidence (harness-v2/43): what is accepted, how it is shrunk, how big it
 * may stay. Pure: the ffmpeg run itself is in publish-evidence.mjs.
 */

export const MAX_IMAGE_WIDTH = 1000;
export const MAX_VIDEO_WIDTH = 720;
/** Decimal, so a file GitHub's own limit would take is never the first to refuse. */
export const MAX_UPLOAD_BYTES = 10_000_000;

const TYPES = new Map([
  ["png", { kind: "image", type: "image/png" }],
  ["jpg", { kind: "image", type: "image/jpeg" }],
  ["jpeg", { kind: "image", type: "image/jpeg" }],
  ["gif", { kind: "image", type: "image/gif" }],
  ["webp", { kind: "image", type: "image/webp" }],
  ["svg", { kind: "image", type: "image/svg+xml" }],
  ["mp4", { kind: "video", type: "video/mp4" }],
  ["mov", { kind: "video", type: "video/quicktime" }],
  ["webm", { kind: "video", type: "video/webm" }],
]);

export const SUPPORTED_EXTENSIONS = [...TYPES.keys()];

const extensionOf = (name) => /\.([A-Za-z0-9]+)$/.exec(name)?.[1].toLowerCase() ?? "";
const stemOf = (name) => name.replace(/\.[A-Za-z0-9]+$/, "");

/** @param {string} name @returns {"image" | "video" | null} */
export const fileKind = (name) => TYPES.get(extensionOf(name))?.kind ?? null;

/** The type GitHub gives an upload: it follows the extension. @param {string} name */
export const contentTypeOf = (name) => TYPES.get(extensionOf(name))?.type ?? null;

/**
 * Width in pixels from the file's header, or null when it is a vector, empty or not that format.
 * @param {Buffer} buffer
 * @param {string} extension
 * @returns {number | null}
 */
export function imageWidth(buffer, extension) {
  const ext = extension.toLowerCase();
  if (ext === "png") {
    const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    return buffer.length >= 24 && buffer.subarray(0, 8).equals(signature)
      ? buffer.readUInt32BE(16)
      : null;
  }
  if (ext === "gif") {
    return buffer.length >= 10 && buffer.toString("ascii", 0, 3) === "GIF"
      ? buffer.readUInt16LE(6)
      : null;
  }
  if (ext === "jpg" || ext === "jpeg") {
    return jpegWidth(buffer);
  }
  if (ext === "webp") {
    return webpWidth(buffer);
  }
  return null;
}

function jpegWidth(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return null;
  }
  let at = 2;
  while (at + 4 <= buffer.length) {
    if (buffer[at] !== 0xff) {
      return null;
    }
    const marker = buffer[at + 1];
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) {
      return at + 9 <= buffer.length ? buffer.readUInt16BE(at + 7) : null;
    }
    at += 2 + buffer.readUInt16BE(at + 2);
  }
  return null;
}

function webpWidth(buffer) {
  if (
    buffer.length < 30 ||
    buffer.toString("ascii", 0, 4) !== "RIFF" ||
    buffer.toString("ascii", 8, 12) !== "WEBP"
  ) {
    return null;
  }
  const chunk = buffer.toString("ascii", 12, 16);
  if (chunk === "VP8X") {
    return buffer.readUIntLE(24, 3) + 1;
  }
  if (chunk === "VP8L") {
    return (buffer.readUInt32LE(21) & 0x3fff) + 1;
  }
  if (chunk === "VP8 ") {
    return buffer.readUInt16LE(26) & 0x3fff;
  }
  return null;
}

/**
 * What to do with one file before upload.
 * @param {{ name: string, width: number | null }} input `width` of an image, null when unknown
 * @returns {{ action: "copy" | "scale" | "encode", kind: "image" | "video", outName: string }
 *   | { action: "refuse", reason: string }}
 */
export function planFile({ name, width }) {
  const kind = fileKind(name);
  if (!kind) {
    return {
      action: "refuse",
      reason: `${name} is not a supported file type (supported: ${SUPPORTED_EXTENSIONS.join(", ")})`,
    };
  }
  if (kind === "video") {
    return { action: "encode", kind, outName: `${stemOf(name)}.mp4` };
  }
  const vector = extensionOf(name) === "svg";
  const fits = width !== null && width <= MAX_IMAGE_WIDTH;
  return { action: vector || fits ? "copy" : "scale", kind, outName: name };
}

/**
 * ffmpeg arguments for a `scale` or `encode` plan. The width is capped, never raised, and kept
 * even, which H.264 needs.
 * @param {{ action: string, outName: string }} plan
 * @param {string} input
 * @param {string} output
 */
export function ffmpegArgs(plan, input, output) {
  const base = ["-y", "-hide_banner", "-loglevel", "error", "-i", input];
  if (plan.action === "encode") {
    return [
      ...base,
      ...["-an", "-vf", `scale='trunc(min(${MAX_VIDEO_WIDTH},iw)/2)*2':-2`],
      ...["-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "28", "-movflags", "+faststart"],
      output,
    ];
  }
  const still = extensionOf(plan.outName) === "gif" ? [] : ["-frames:v", "1"];
  return [...base, "-vf", `scale='min(${MAX_IMAGE_WIDTH},iw)':-2`, ...still, output];
}

/** @param {{ name: string, bytes: number }} input */
export function checkUploadSize({ name, bytes }) {
  if (bytes === 0) {
    return { ok: false, reason: `${name} is empty` };
  }
  if (bytes > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      reason: `${name} is ${formatBytes(bytes)} after compression, over the 10 MB limit`,
    };
  }
  return { ok: true };
}

/** @param {number} bytes */
export function formatBytes(bytes) {
  if (bytes < 1000) {
    return `${bytes} B`;
  }
  return bytes < 1_000_000
    ? `${(bytes / 1000).toFixed(1)} KB`
    : `${(bytes / 1_000_000).toFixed(1)} MB`;
}

/** @param {{ name: string, before: number, after: number }} input */
export const formatSizeLine = ({ name, before, after }) =>
  `${name}: ${formatBytes(before)} -> ${formatBytes(after)}`;
