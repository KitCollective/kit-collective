const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:3000/v1";

export function getApiBase(): string {
  return API_BASE.replace(/\/$/, "");
}

/** Join API base (…/v1) with a contract path; strips a redundant /v1 prefix from legacy photoPath values. */
export function joinApiPath(base: string, path: string): string {
  const normalizedBase = base.replace(/\/$/, "");
  const normalizedPath = path.startsWith("/v1/") ? path.slice(3) : path;
  return `${normalizedBase}${normalizedPath.startsWith("/") ? normalizedPath : `/${normalizedPath}`}`;
}

function hasJsonBody(body: BodyInit | null | undefined): boolean {
  if (body === undefined || body === null) {
    return false;
  }
  if (typeof body === "string") {
    return body.length > 0;
  }
  return true;
}

type BearerRefusedListener = (token: string) => void;

const bearerRefusedListeners = new Set<BearerRefusedListener>();

/** Calls back with the Bearer the API answered 401 to. Returns the unsubscribe. */
export function onBearerRefused(listener: BearerRefusedListener): () => void {
  bearerRefusedListeners.add(listener);
  return () => {
    bearerRefusedListeners.delete(listener);
  };
}

type ApiRequest = RequestInit & { token?: string };

/** One request to the API. Reports a refused Bearer; the caller handles the response. */
export async function apiRequest(path: string, options: ApiRequest = {}): Promise<Response> {
  const { token, headers, ...rest } = options;
  const response = await fetch(joinApiPath(getApiBase(), path), {
    ...rest,
    headers: {
      ...(hasJsonBody(rest.body) ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });
  if (token && response.status === 401) {
    for (const listener of bearerRefusedListeners) {
      listener(token);
    }
  }
  return response;
}

/** What a failed response says to Staff: the API's own sentence, never a raw body. */
export async function errorMessage(response: Response): Promise<string> {
  const fallback = `Request failed (${response.status}).`;
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return fallback;
  }
  if (typeof body !== "object" || body === null || !("message" in body)) {
    return fallback;
  }
  const messages: unknown[] = Array.isArray(body.message) ? body.message : [body.message];
  const message = messages.find((entry) => typeof entry === "string" && entry.length > 0);
  return typeof message === "string" ? message : fallback;
}

export async function apiFetch<T>(path: string, options: ApiRequest = {}): Promise<T> {
  const response = await apiRequest(path, options);

  if (!response.ok) {
    throw new Error(await errorMessage(response));
  }

  if (response.status === 204) {
    // SAFETY: Admin SPA only calls JSON endpoints that return a body; 204 is treated as void.
    return undefined as T;
  }

  const body: unknown = await response.json();
  // SAFETY: Callers pass the expected response schema type and validate with Zod at the seam.
  return body as T;
}
