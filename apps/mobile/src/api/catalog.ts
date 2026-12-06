import {
  catalogClubSearchResponseSchema,
  catalogClubSeasonsResponseSchema,
  catalogFacetSearchResponseSchema,
} from "@kit/api-contract";
import { apiFetch } from "@/api/api-fetch";
import { copy, getLocale } from "@/locales";
import { getApiBaseUrl } from "./config";

async function authGet(path: string, accessToken: string): Promise<Response> {
  return apiFetch(`${getApiBaseUrl()}${path}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
}

export async function searchCatalogClubs(
  accessToken: string,
  query: string,
  locale: string = getLocale(),
) {
  const params = new URLSearchParams({ q: query, locale });
  const response = await authGet(`/v1/catalog/clubs/search?${params}`, accessToken);

  if (!response.ok) {
    throw new Error(copy.api.catalog.search);
  }

  return catalogClubSearchResponseSchema.parse(await response.json());
}

export async function searchCatalogCountries(
  accessToken: string,
  query: string,
  locale: string = getLocale(),
) {
  const params = new URLSearchParams({ q: query, locale });
  const response = await authGet(`/v1/catalog/countries/search?${params}`, accessToken);

  if (!response.ok) {
    throw new Error(copy.api.catalog.search);
  }

  return catalogFacetSearchResponseSchema.parse(await response.json());
}

export async function searchCatalogLeagues(
  accessToken: string,
  query: string,
  locale: string = getLocale(),
) {
  const params = new URLSearchParams({ q: query, locale });
  const response = await authGet(`/v1/catalog/leagues/search?${params}`, accessToken);

  if (!response.ok) {
    throw new Error(copy.api.catalog.search);
  }

  return catalogFacetSearchResponseSchema.parse(await response.json());
}

export async function searchCatalogPlayers(
  accessToken: string,
  query: string,
  locale: string = getLocale(),
  scope?: { clubId?: string; seasonId?: string },
) {
  const params = new URLSearchParams({ locale });
  const trimmed = query.trim();
  if (trimmed) {
    params.set("q", trimmed);
  }
  if (scope?.clubId) {
    params.set("clubId", scope.clubId);
  }
  if (scope?.seasonId) {
    params.set("seasonId", scope.seasonId);
  }
  const response = await authGet(`/v1/catalog/players/search?${params}`, accessToken);

  if (!response.ok) {
    throw new Error(copy.api.catalog.search);
  }

  return catalogFacetSearchResponseSchema.parse(await response.json());
}

export async function fetchClubSeasons(accessToken: string, clubId: string) {
  const response = await authGet(`/v1/catalog/clubs/${clubId}/seasons`, accessToken);

  if (!response.ok) {
    throw new Error(copy.api.catalog.seasons);
  }

  return catalogClubSeasonsResponseSchema.parse(await response.json());
}

export async function fetchSeasonPatches(accessToken: string, seasonId: string) {
  const response = await authGet(`/v1/catalog/seasons/${seasonId}/patches`, accessToken);

  if (!response.ok) {
    throw new Error(copy.api.catalog.badges);
  }

  return catalogFacetSearchResponseSchema.parse(await response.json());
}
