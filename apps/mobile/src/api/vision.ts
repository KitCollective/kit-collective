import {
  billingPaywallErrorSchema,
  type VisionJobResponse,
  type VisionLogRequest,
  type VisionSuggestRequest,
  visionJobResponseSchema,
  visionLogResponseSchema,
  visionSuggestResponseSchema,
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

export class VisionPremiumRequiredError extends Error {
  constructor() {
    super("Premium is required");
    this.name = "VisionPremiumRequiredError";
  }
}

/** A non-ok Vision response; the status is what the identity log names. */
export class VisionRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "VisionRequestError";
    this.status = status;
  }
}

async function throwIfPremiumRequired(response: Response): Promise<void> {
  if (response.status !== 402) {
    return;
  }

  const body = await response.json().catch(() => null);
  const parsed = billingPaywallErrorSchema.safeParse(body);
  if (parsed.success && parsed.data.code === "PREMIUM_REQUIRED") {
    throw new VisionPremiumRequiredError();
  }
}

export async function startVisionSuggest(
  accessToken: string,
  payload: VisionSuggestRequest,
): Promise<string> {
  const response = await requestJson("/v1/collection/vision/suggest", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": getLocale(),
    },
    body: JSON.stringify(payload),
  });

  await throwIfPremiumRequired(response);

  if (!response.ok) {
    throw new VisionRequestError(copy.api.vision.start, response.status);
  }

  const body = visionSuggestResponseSchema.parse(await response.json());
  return body.jobId;
}

export async function fetchVisionJob(
  accessToken: string,
  jobId: string,
): Promise<VisionJobResponse> {
  const response = await requestJson(`/v1/collection/vision/jobs/${jobId}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": getLocale(),
    },
  });

  if (!response.ok) {
    throw new VisionRequestError(copy.api.vision.suggestions, response.status);
  }

  return visionJobResponseSchema.parse(await response.json());
}

export async function logVisionAction(
  accessToken: string,
  payload: VisionLogRequest,
): Promise<void> {
  const response = await requestJson("/v1/collection/vision/log", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(copy.api.vision.log);
  }

  visionLogResponseSchema.parse(await response.json());
}

export async function startUnsignedVisionSuggest(payload: VisionSuggestRequest): Promise<string> {
  const response = await requestJson("/v1/collection/vision/suggest/unsigned", {
    method: "POST",
    headers: {
      "Accept-Language": getLocale(),
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new VisionRequestError(copy.api.vision.start, response.status);
  }

  const body = visionSuggestResponseSchema.parse(await response.json());
  return body.jobId;
}

export async function fetchUnsignedVisionJob(jobId: string): Promise<VisionJobResponse> {
  const response = await requestJson(`/v1/collection/vision/jobs/${jobId}/unsigned`, {
    headers: {
      "Accept-Language": getLocale(),
    },
  });

  if (!response.ok) {
    throw new VisionRequestError(copy.api.vision.suggestions, response.status);
  }

  return visionJobResponseSchema.parse(await response.json());
}
