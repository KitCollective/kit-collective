import {
  billingPaywallErrorSchema,
  type WishlistEntries,
  type WishlistEntry,
  type WishlistEntryWrite,
  type WishlistMatchPreview,
  type WishlistMatchPreviewQuery,
  wishlistEntriesSchema,
  wishlistEntrySchema,
  wishlistMatchPreviewSchema,
  wishlistUnseenCountSchema,
} from "@kit/api-contract";
import { apiFetch } from "@/api/api-fetch";
import { copy, getLocale } from "@/locales";
import { getApiBaseUrl } from "./config";

async function requestJson(
  path: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);
  if (!headers.has("Accept-Language")) {
    headers.set("Accept-Language", getLocale());
  }
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }

  return apiFetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers,
  });
}

export class WishlistPremiumRequiredError extends Error {
  constructor() {
    super("Premium is required");
    this.name = "WishlistPremiumRequiredError";
  }
}

async function parseWishlistError(response: Response): Promise<never> {
  const body = await response.json().catch(() => null);
  if (body) {
    const parsed = billingPaywallErrorSchema.safeParse(body);
    if (parsed.success && parsed.data.code === "PREMIUM_REQUIRED") {
      throw new WishlistPremiumRequiredError();
    }
  }

  throw new Error(copy.api.wishlist.update);
}

export async function fetchWishlistEntries(accessToken: string): Promise<WishlistEntries> {
  const response = await requestJson("/v1/wishlist/entries", accessToken);

  if (!response.ok) {
    throw new Error(copy.api.wishlist.list);
  }

  return wishlistEntriesSchema.parse(await response.json());
}

/** The light badge request: counts unseen Matches and marks nothing. */
export async function fetchWishlistUnseenCount(accessToken: string): Promise<number> {
  const response = await requestJson("/v1/wishlist/matches/unseen-count", accessToken);

  if (!response.ok) {
    throw new Error(copy.api.wishlist.unseen);
  }

  return wishlistUnseenCountSchema.parse(await response.json()).unseenCount;
}

/** What unsaved criteria match right now. Stores nothing and marks nothing seen. */
export async function previewWishlistMatches(
  accessToken: string,
  query: WishlistMatchPreviewQuery,
): Promise<WishlistMatchPreview> {
  const response = await requestJson("/v1/wishlist/matches/preview", accessToken, {
    method: "POST",
    body: JSON.stringify(query),
  });

  if (response.status === 402) {
    await parseWishlistError(response);
  }

  if (!response.ok) {
    throw new Error(copy.api.wishlist.matches);
  }

  return wishlistMatchPreviewSchema.parse(await response.json());
}

export async function createWishlistEntry(
  accessToken: string,
  payload: WishlistEntryWrite,
): Promise<WishlistEntry> {
  const response = await requestJson("/v1/wishlist/entries", accessToken, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (response.status === 402) {
    await parseWishlistError(response);
  }

  if (!response.ok) {
    throw new Error(copy.api.wishlist.create);
  }

  return wishlistEntrySchema.parse(await response.json());
}

export async function updateWishlistEntry(
  accessToken: string,
  entryId: string,
  payload: WishlistEntryWrite,
): Promise<WishlistEntry> {
  const response = await requestJson(`/v1/wishlist/entries/${entryId}`, accessToken, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

  if (response.status === 402) {
    await parseWishlistError(response);
  }

  if (!response.ok) {
    throw new Error(copy.api.wishlist.updateEntry);
  }

  return wishlistEntrySchema.parse(await response.json());
}

export async function deleteWishlistEntry(accessToken: string, entryId: string): Promise<void> {
  const response = await requestJson(`/v1/wishlist/entries/${entryId}`, accessToken, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error(copy.api.wishlist.removeEntry);
  }
}
