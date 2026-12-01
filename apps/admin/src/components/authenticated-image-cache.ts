import { apiRequest } from "../api/client.js";

const blobUrls = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();
/** Moves on at every clear, so a request from before it cannot fill the cache again. */
let generation = 0;

function cacheKey(path: string, token: string): string {
  return `${path}\0${token}`;
}

export function peekAuthenticatedBlob(path: string, token: string): string | null {
  return blobUrls.get(cacheKey(path, token)) ?? null;
}

export function loadAuthenticatedBlob(path: string, token: string): Promise<string> {
  const key = cacheKey(path, token);
  const cached = blobUrls.get(key);
  if (cached) {
    return Promise.resolve(cached);
  }
  const pending = inflight.get(key);
  if (pending) {
    return pending;
  }
  const startedIn = generation;
  const request = apiRequest(path, { token })
    .then((response) => {
      if (!response.ok) {
        throw new Error("Failed to load image");
      }
      return response.blob();
    })
    .then((blob) => {
      if (startedIn !== generation) {
        throw new Error("Image cache was cleared");
      }
      const objectUrl = URL.createObjectURL(blob);
      blobUrls.set(key, objectUrl);
      inflight.delete(key);
      return objectUrl;
    })
    .catch((error: unknown) => {
      if (startedIn === generation) {
        inflight.delete(key);
      }
      throw error;
    });
  inflight.set(key, request);
  return request;
}

export function prefetchAuthenticatedBlobs(
  paths: Array<string | undefined | null>,
  token: string,
): void {
  for (const path of paths) {
    if (path) {
      loadAuthenticatedBlob(path, token).catch(() => undefined);
    }
  }
}

export function clearAuthenticatedBlobCache(): void {
  generation += 1;
  for (const url of blobUrls.values()) {
    URL.revokeObjectURL(url);
  }
  blobUrls.clear();
  inflight.clear();
}
