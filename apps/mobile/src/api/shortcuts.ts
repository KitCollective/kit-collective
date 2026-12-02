import {
  type CollectionShortcut,
  type CollectionShortcuts,
  type CollectionShortcutWrite,
  collectionShortcutSchema,
  collectionShortcutsSchema,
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

export async function fetchCollectionShortcuts(accessToken: string): Promise<CollectionShortcuts> {
  const response = await requestJson("/v1/collection/shortcuts", accessToken);

  if (!response.ok) {
    throw new Error(copy.api.shortcuts.list);
  }

  return collectionShortcutsSchema.parse(await response.json());
}

export async function createCollectionShortcut(
  accessToken: string,
  payload: CollectionShortcutWrite,
): Promise<CollectionShortcut> {
  const response = await requestJson("/v1/collection/shortcuts", accessToken, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(copy.api.shortcuts.create);
  }

  return collectionShortcutSchema.parse(await response.json());
}

export async function updateCollectionShortcut(
  accessToken: string,
  shortcutId: string,
  payload: CollectionShortcutWrite,
): Promise<CollectionShortcut> {
  const response = await requestJson(`/v1/collection/shortcuts/${shortcutId}`, accessToken, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(copy.api.shortcuts.update);
  }

  return collectionShortcutSchema.parse(await response.json());
}

export async function reorderCollectionShortcuts(
  accessToken: string,
  orderedIds: string[],
): Promise<CollectionShortcuts> {
  const response = await requestJson("/v1/collection/shortcuts/reorder", accessToken, {
    method: "PUT",
    body: JSON.stringify({ orderedIds }),
  });

  if (!response.ok) {
    throw new Error(copy.api.shortcuts.reorder);
  }

  return collectionShortcutsSchema.parse(await response.json());
}

export async function deleteCollectionShortcut(
  accessToken: string,
  shortcutId: string,
): Promise<void> {
  const response = await requestJson(`/v1/collection/shortcuts/${shortcutId}`, accessToken, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error(copy.api.shortcuts.remove);
  }
}
