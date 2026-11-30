import { createHash } from "node:crypto";

/**
 * ImageFetcher — fetches one kit image directly from FKA's own CDN (not via Firecrawl, so no
 * credits). Polite: identifying User-Agent with a contact, no cookies, no circumvention of
 * challenges. 403/429/5xx and HTML responses give an error that the caller records and moves on from.
 */

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export type ImageFetchResponse = {
  status: number;
  ok: boolean;
  headers: { get(name: string): string | null };
  arrayBuffer(): Promise<ArrayBuffer>;
};
export type ImageFetchLike = (
  url: string,
  init: { headers: Record<string, string>; redirect: "follow" | "manual"; signal?: AbortSignal },
) => Promise<ImageFetchResponse>;

export class ImageFetchError extends Error {
  constructor(
    message: string,
    readonly kind: "blocked" | "rate_limited" | "not_found" | "http" | "invalid" | "network",
    readonly httpStatus: number | null = null,
  ) {
    super(message);
    this.name = "ImageFetchError";
  }
}

export type FetchedImage = {
  bytes: Uint8Array;
  sha256: string;
  contentType: string;
  ext: string;
  byteSize: number;
  width: number | null;
  height: number | null;
};

/** Only FKA's own image addresses are fetched. */
export function isAllowedImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    return (
      host === "cdn.footballkitarchive.com" ||
      (host === "www.footballkitarchive.com" && parsed.pathname.startsWith("/cdn/"))
    );
  } catch {
    return false;
  }
}

/** Width and height from the file header (PNG, JPEG, GIF, WebP) without dependencies. */
export function imageDimensions(
  bytes: Uint8Array,
  contentType: string,
): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    if (contentType === "image/png" && bytes.length >= 24) {
      return { width: view.getUint32(16), height: view.getUint32(20) };
    }
    if (contentType === "image/gif" && bytes.length >= 10) {
      return { width: view.getUint16(6, true), height: view.getUint16(8, true) };
    }
    if (contentType === "image/jpeg") {
      let offset = 2;
      while (offset + 9 < bytes.length) {
        if (view.getUint8(offset) !== 0xff) {
          offset += 1;
          continue;
        }
        const marker = view.getUint8(offset + 1);
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
        }
        offset += 2 + view.getUint16(offset + 2);
      }
      return null;
    }
    if (contentType === "image/webp" && bytes.length >= 30) {
      const chunk = String.fromCharCode(...bytes.slice(12, 16));
      if (chunk === "VP8 ") {
        return {
          width: view.getUint16(26, true) & 0x3fff,
          height: view.getUint16(28, true) & 0x3fff,
        };
      }
      if (chunk === "VP8L") {
        const bits = view.getUint32(21, true);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
      }
      if (chunk === "VP8X") {
        return {
          width: (view.getUint8(24) | (view.getUint8(25) << 8) | (view.getUint8(26) << 16)) + 1,
          height: (view.getUint8(27) | (view.getUint8(28) << 8) | (view.getUint8(29) << 16)) + 1,
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export type ImageFetcherOptions = {
  fetch?: ImageFetchLike;
  /** Identifying User-Agent with a contact, e.g. "KitCollectiveBot/1.0 (+mailto:…)". */
  userAgent: string;
  timeoutMs?: number;
  maxBytes?: number;
};

export class ImageFetcher {
  private readonly fetchImpl: ImageFetchLike;

  constructor(private readonly options: ImageFetcherOptions) {
    this.fetchImpl = options.fetch ?? ((url, init) => fetch(url, init));
  }

  async fetchImage(url: string): Promise<FetchedImage> {
    if (!isAllowedImageUrl(url)) {
      throw new ImageFetchError("Image host is not an FKA CDN address", "invalid");
    }
    const maxBytes = this.options.maxBytes ?? MAX_IMAGE_BYTES;
    let response: ImageFetchResponse;
    try {
      response = await this.fetchImpl(url, {
        headers: { "User-Agent": this.options.userAgent, Accept: "image/*" },
        redirect: "follow",
        signal: AbortSignal.timeout(this.options.timeoutMs ?? 30_000),
      });
    } catch (error) {
      throw new ImageFetchError(
        `Image request failed: ${error instanceof Error ? error.message : String(error)}`,
        "network",
      );
    }
    if (response.status === 403) {
      throw new ImageFetchError("Image CDN answered 403", "blocked", 403);
    }
    if (response.status === 429) {
      throw new ImageFetchError("Image CDN answered 429", "rate_limited", 429);
    }
    if (response.status === 404 || response.status === 410) {
      throw new ImageFetchError(
        `Image not found (${response.status})`,
        "not_found",
        response.status,
      );
    }
    if (!response.ok) {
      throw new ImageFetchError(`Image CDN answered ${response.status}`, "http", response.status);
    }
    const contentType =
      (response.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
    const ext = ALLOWED_TYPES[contentType];
    if (!ext) {
      // Typically an HTML challenge or error page: never try to get around it.
      throw new ImageFetchError(
        `Unexpected content-type "${contentType || "none"}"`,
        "invalid",
        response.status,
      );
    }
    const declared = Number(response.headers.get("content-length") ?? "0");
    if (declared > maxBytes) {
      throw new ImageFetchError(`Image too large (${declared} bytes)`, "invalid", response.status);
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > maxBytes) {
      throw new ImageFetchError(
        `Image size ${bytes.byteLength} bytes is not allowed`,
        "invalid",
        response.status,
      );
    }
    const dims = imageDimensions(bytes, contentType);
    return {
      bytes,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      contentType,
      ext,
      byteSize: bytes.byteLength,
      width: dims?.width ?? null,
      height: dims?.height ?? null,
    };
  }
}
