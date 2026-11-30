import {
  type CollectionBiddingPatch,
  type CollectionDiscoverCatalogDrill,
  type CollectionDiscoverHome,
  type CollectionDiscoverJerseys,
  type CollectionDiscoverTypeahead,
  type CollectionJersey,
  type CollectionPeerJersey,
  type CollectionPrivatePatch,
  type CollectionRespondBidResponse,
  type CollectionSendBidRequest,
  type CollectionSendBidResponse,
  collectionDiscoverCatalogDrillSchema,
  collectionDiscoverHomeSchema,
  collectionDiscoverJerseysSchema,
  collectionDiscoverTypeaheadSchema,
  collectionJerseySchema,
  collectionPeerJerseySchema,
  collectionRespondBidResponseSchema,
  collectionSendBidRequestSchema,
  collectionSendBidResponseSchema,
} from "@kit/api-contract";
import { copy } from "@/locales";
import { getApiBaseUrl } from "./config";

async function requestJson(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers,
  });
}

export class BiddingFetchError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "BiddingFetchError";
  }
}

export async function fetchDiscoverHome(accessToken: string): Promise<CollectionDiscoverHome> {
  const response = await requestJson("/v1/collection/discover/home", {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": "da",
    },
  });

  if (!response.ok) {
    throw new BiddingFetchError(copy.api.bidding.home, response.status);
  }

  return collectionDiscoverHomeSchema.parse(await response.json());
}

const CATALOG_DRILL_SEGMENTS: Record<
  CollectionDiscoverCatalogDrill["kind"],
  "clubs" | "national-teams" | "players" | "kits"
> = {
  club: "clubs",
  national_team: "national-teams",
  player: "players",
  kit: "kits",
};

export async function fetchDiscoverCatalogDrill(
  accessToken: string,
  kind: CollectionDiscoverCatalogDrill["kind"],
  entityId: string,
): Promise<CollectionDiscoverCatalogDrill> {
  const segment = CATALOG_DRILL_SEGMENTS[kind];
  const response = await requestJson(`/v1/collection/discover/${segment}/${entityId}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": "da",
    },
  });

  if (!response.ok) {
    throw new BiddingFetchError(copy.api.bidding.catalog, response.status);
  }

  return collectionDiscoverCatalogDrillSchema.parse(await response.json());
}

export async function fetchDiscoverTypeahead(
  accessToken: string,
  query: string,
): Promise<CollectionDiscoverTypeahead> {
  const trimmed = query.trim();
  const response = await requestJson(
    `/v1/collection/discover/typeahead?q=${encodeURIComponent(trimmed)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Accept-Language": "da",
      },
    },
  );

  if (!response.ok) {
    throw new BiddingFetchError(copy.api.bidding.search, response.status);
  }

  return collectionDiscoverTypeaheadSchema.parse(await response.json());
}

export async function fetchDiscoverJerseys(
  accessToken: string,
  query?: string,
): Promise<CollectionDiscoverJerseys> {
  const search = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
  const response = await requestJson(`/v1/collection/discover/jerseys${search}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": "da",
    },
  });

  if (!response.ok) {
    throw new BiddingFetchError(copy.api.bidding.searchJerseys, response.status);
  }

  return collectionDiscoverJerseysSchema.parse(await response.json());
}

export async function fetchPeerJersey(
  accessToken: string,
  jerseyId: string,
): Promise<CollectionPeerJersey> {
  const response = await requestJson(`/v1/collection/jerseys/${jerseyId}/peer`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": "da",
    },
  });

  if (!response.ok) {
    throw new BiddingFetchError(copy.api.bidding.jersey, response.status);
  }

  return collectionPeerJerseySchema.parse(await response.json());
}

export async function patchJerseyBidding(
  accessToken: string,
  jerseyId: string,
  payload: CollectionBiddingPatch,
): Promise<CollectionJersey> {
  const response = await requestJson(`/v1/collection/jerseys/${jerseyId}/bidding`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new BiddingFetchError(copy.api.bidding.updateBidding, response.status);
  }

  // SAFETY: the /v1 collection PATCH returns an envelope { jersey: CollectionJersey };
  // collectionJerseySchema.parse validates the payload at this seam.
  const body = (await response.json()) as { jersey: CollectionJersey };
  return collectionJerseySchema.parse(body.jersey);
}

export async function patchJerseyPrivate(
  accessToken: string,
  jerseyId: string,
  payload: CollectionPrivatePatch,
): Promise<CollectionJersey> {
  const response = await requestJson(`/v1/collection/jerseys/${jerseyId}/private`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new BiddingFetchError(copy.api.bidding.updatePrivacy, response.status);
  }

  // SAFETY: the /v1 collection PATCH returns an envelope { jersey: CollectionJersey };
  // collectionJerseySchema.parse validates the payload at this seam.
  const body = (await response.json()) as { jersey: CollectionJersey };
  return collectionJerseySchema.parse(body.jersey);
}

export async function sendBid(
  accessToken: string,
  jerseyId: string,
  payload: CollectionSendBidRequest,
): Promise<CollectionSendBidResponse> {
  const body = collectionSendBidRequestSchema.parse(payload);
  const response = await requestJson(`/v1/collection/jerseys/${jerseyId}/bids`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new BiddingFetchError(copy.api.bidding.send, response.status);
  }

  return collectionSendBidResponseSchema.parse(await response.json());
}

export async function respondBid(
  accessToken: string,
  conversationId: string,
  messageId: string,
  decision: "accept" | "decline",
): Promise<CollectionRespondBidResponse> {
  const response = await requestJson(
    `/v1/collection/conversations/${conversationId}/messages/${messageId}/bid`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ decision }),
    },
  );

  if (!response.ok) {
    throw new BiddingFetchError(copy.api.bidding.update, response.status);
  }

  return collectionRespondBidResponseSchema.parse(await response.json());
}
