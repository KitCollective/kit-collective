import { type IdentityBlockedCollector, identityBlockedCollectorsSchema } from "@kit/api-contract";
import { apiFetch } from "@/api/api-fetch";
import { getApiBaseUrl } from "@/api/config";

async function request(path: string, accessToken: string, method = "GET"): Promise<Response> {
  const response = await apiFetch(`${getApiBaseUrl()}${path}`, {
    method,
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error(`Blocked collectors request failed with ${response.status}`);
  }
  return response;
}

export async function fetchBlockedCollectors(
  accessToken: string,
): Promise<IdentityBlockedCollector[]> {
  const response = await request("/v1/identity/blocks", accessToken);
  return identityBlockedCollectorsSchema.parse(await response.json()).collectors;
}

export async function unblockCollector(accessToken: string, collectorId: string): Promise<void> {
  await request(`/v1/identity/blocks/${collectorId}`, accessToken, "DELETE");
}
