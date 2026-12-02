import {
  collectionBlockPeerResponseSchema,
  collectionReportPeerRequestSchema,
  collectionReportPeerResponseSchema,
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

export class ModerationFetchError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ModerationFetchError";
  }
}

export async function reportPeer(
  accessToken: string,
  peerId: string,
  body: { reason?: string; userJerseyId?: string },
): Promise<void> {
  const payload = collectionReportPeerRequestSchema.parse(body);
  const response = await requestJson(`/v1/moderation/peers/${peerId}/report`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": getLocale(),
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new ModerationFetchError(copy.api.moderation.report, response.status);
  }

  collectionReportPeerResponseSchema.parse(await response.json());
}

export async function blockPeer(accessToken: string, peerId: string): Promise<void> {
  const response = await requestJson(`/v1/moderation/peers/${peerId}/block`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": getLocale(),
    },
  });

  if (!response.ok) {
    throw new ModerationFetchError(copy.api.moderation.block, response.status);
  }

  collectionBlockPeerResponseSchema.parse(await response.json());
}
