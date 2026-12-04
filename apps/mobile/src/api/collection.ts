import {
  type CollectionJersey,
  type CollectionJerseys,
  type CollectionJerseyUpdate,
  type CollectionPhotoVariantQuery,
  type CollectionSavePhoto,
  type CollectionSaveRequest,
  type CollectionSaveResponse,
  type CollectionStoryPatch,
  collectionDeleteBatchSchema,
  collectionJerseySchema,
  collectionJerseysSchema,
  collectionJerseyUpdateResponseSchema,
  collectionSavePhotoSchema,
  collectionSaveRequestSchema,
  collectionSaveResponseSchema,
} from "@kit/api-contract";
import { apiFetch } from "@/api/api-fetch";
import { copy, getLocale } from "@/locales";
import { getApiBaseUrl } from "./config";

async function requestJson(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }

  return apiFetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers,
  });
}

export class CollectionFetchError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "CollectionFetchError";
  }
}

export async function fetchCollectionJerseys(
  accessToken: string,
  shortcutId?: string | null,
): Promise<CollectionJerseys> {
  const query = shortcutId ? `?shortcutId=${encodeURIComponent(shortcutId)}` : "";
  const response = await requestJson(`/v1/collection/jerseys${query}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": getLocale(),
    },
  });

  if (!response.ok) {
    throw new CollectionFetchError(copy.api.collection.list, response.status);
  }

  return collectionJerseysSchema.parse(await response.json());
}

export async function saveUserJersey(
  accessToken: string,
  payload: CollectionSaveRequest,
): Promise<CollectionSaveResponse> {
  const body = collectionSaveRequestSchema.parse(payload);
  const response = await requestJson("/v1/collection/jerseys/save", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": getLocale(),
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(copy.api.collection.save);
  }

  return collectionSaveResponseSchema.parse(await response.json());
}

export async function updateUserJersey(
  accessToken: string,
  jerseyId: string,
  payload: CollectionJerseyUpdate,
): Promise<CollectionJersey> {
  const response = await requestJson(`/v1/collection/jerseys/${jerseyId}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": getLocale(),
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new CollectionFetchError(copy.api.collection.update, response.status);
  }

  const body = collectionJerseyUpdateResponseSchema.parse(await response.json());
  return collectionJerseySchema.parse(body.jersey);
}

/** Sets the signed flag or the story; what is left out stays as it is. */
export async function updateJerseyStory(
  accessToken: string,
  jerseyId: string,
  payload: CollectionStoryPatch,
): Promise<CollectionJersey> {
  const response = await requestJson(`/v1/collection/jerseys/${jerseyId}/story`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": getLocale(),
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new CollectionFetchError(copy.api.collection.update, response.status);
  }

  const body = collectionJerseyUpdateResponseSchema.parse(await response.json());
  return collectionJerseySchema.parse(body.jersey);
}

/** Adds one photo to an owned jersey; resolves to the jersey with its full photo list. */
export async function addUserJerseyPhoto(
  accessToken: string,
  jerseyId: string,
  photo: CollectionSavePhoto,
): Promise<CollectionJersey> {
  const body = collectionSavePhotoSchema.parse(photo);
  const response = await requestJson(`/v1/collection/jerseys/${jerseyId}/photos`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": getLocale(),
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new CollectionFetchError(copy.api.collection.addPhoto, response.status);
  }

  const parsed = collectionJerseyUpdateResponseSchema.parse(await response.json());
  return collectionJerseySchema.parse(parsed.jersey);
}

export async function deleteUserJersey(accessToken: string, jerseyId: string): Promise<void> {
  const response = await requestJson(`/v1/collection/jerseys/${jerseyId}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw new CollectionFetchError(copy.api.collection.remove, response.status);
  }
}

/** Fortryd ophængningen: removes a whole saved batch in one request. */
export async function deleteUserJerseys(accessToken: string, jerseyIds: string[]): Promise<void> {
  const body = collectionDeleteBatchSchema.parse({ jerseyIds });
  const response = await requestJson("/v1/collection/jerseys/delete-batch", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new CollectionFetchError(copy.api.collection.remove, response.status);
  }
}

export function resolvePhotoUrl(photoUrl: string, variant?: CollectionPhotoVariantQuery): string {
  const base = photoUrl.startsWith("http") ? photoUrl : `${getApiBaseUrl()}${photoUrl}`;
  if (!variant) {
    return base;
  }
  const separator = base.includes("?") ? "&" : "?";
  return `${base}${separator}variant=${variant}`;
}

export async function uploadPhotoOriginal(
  accessToken: string,
  photoId: string,
  contentBase64: string,
): Promise<void> {
  const response = await requestJson(`/v1/collection/photos/${photoId}/original`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ contentBase64 }),
  });

  if (!response.ok) {
    throw new CollectionFetchError(copy.api.collection.uploadOriginal, response.status);
  }
}
