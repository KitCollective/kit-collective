import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/** Signature headers for both incoming API calls and outgoing webhooks. */
export const SIGNATURE_HEADER = "x-kc-signature";
export const TIMESTAMP_HEADER = "x-kc-timestamp";
export const SIGNATURE_VERSION = "v1";
/** Maximum difference between the sender's timestamp and our clock (seconds). */
export const DEFAULT_TOLERANCE_SECONDS = 300;

export function sha256Hex(input: string | Uint8Array): string {
  return createHash("sha256").update(input).digest("hex");
}

/**
 * The canonical string that is signed for an incoming call:
 * `<timestamp>.<METHOD>.<path incl. query>.<raw body>` (empty body for GET).
 */
export function canonicalRequestString(input: {
  timestamp: string;
  method: string;
  pathWithQuery: string;
  body: string;
}): string {
  return `${input.timestamp}.${input.method.toUpperCase()}.${input.pathWithQuery}.${input.body}`;
}

export function hmacHex(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function signatureHeaderValue(secret: string, payload: string): string {
  return `${SIGNATURE_VERSION}=${hmacHex(secret, payload)}`;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}

export type SignatureCheck =
  | { ok: true }
  | { ok: false; reason: "missing" | "malformed" | "stale" | "mismatch" };

/** Verifies a signature. Accepts several "v1=..." separated by commas (key rotation). */
export function verifySignature(input: {
  secret: string;
  payload: string;
  timestamp: string | undefined;
  signature: string | undefined;
  nowSeconds?: number;
  toleranceSeconds?: number;
}): SignatureCheck {
  if (!input.timestamp || !input.signature) {
    return { ok: false, reason: "missing" };
  }
  if (!/^\d{9,12}$/.test(input.timestamp)) {
    return { ok: false, reason: "malformed" };
  }
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = input.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS;
  if (Math.abs(now - Number(input.timestamp)) > tolerance) {
    return { ok: false, reason: "stale" };
  }
  const expected = hmacHex(input.secret, input.payload);
  const provided = input.signature
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${SIGNATURE_VERSION}=`))
    .map((part) => part.slice(SIGNATURE_VERSION.length + 1));
  if (provided.length === 0) {
    return { ok: false, reason: "malformed" };
  }
  return provided.some((candidate) => constantTimeEqualHex(candidate, expected))
    ? { ok: true }
    : { ok: false, reason: "mismatch" };
}
