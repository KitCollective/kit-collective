import type { PushDeviceRegister } from "@kit/api-contract";
import { pushDeviceRegisterSchema, pushDeviceUnregisterSchema } from "@kit/api-contract";
import { apiFetch } from "@/api/api-fetch";
import { getApiBaseUrl } from "./config";

async function send(method: "PUT" | "DELETE", accessToken: string, body: unknown, ms: number) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), ms);
  try {
    const response = await apiFetch(`${getApiBaseUrl()}/v1/notify/push-devices`, {
      method,
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: abort.signal,
    });
    if (!response.ok) {
      // Never shown: every caller treats a push device call as best-effort.
      throw new Error(`push device ${method} ${response.status}`);
    }
  } finally {
    clearTimeout(timer);
  }
}

export function registerPushDevice(accessToken: string, device: PushDeviceRegister) {
  return send("PUT", accessToken, pushDeviceRegisterSchema.parse(device), 10_000);
}

/** Short wait: log out must not hang on a phone without a connection. */
export function unregisterPushDevice(accessToken: string, token: string) {
  return send("DELETE", accessToken, pushDeviceUnregisterSchema.parse({ token }), 3_000);
}
