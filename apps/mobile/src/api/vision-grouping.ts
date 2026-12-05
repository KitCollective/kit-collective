import type {
  VisionGroupingAppendRequest,
  VisionGroupingOpenRequest,
  VisionGroupingSuggestRequest,
  VisionJobResponse,
} from "@kit/api-contract";
import {
  visionGroupingAppendRequestSchema,
  visionGroupingAppendResponseSchema,
  visionGroupingOpenRequestSchema,
  visionGroupingSuggestRequestSchema,
  visionJobResponseSchema,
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

export async function startVisionGroupingSuggest(
  accessToken: string,
  payload: VisionGroupingSuggestRequest,
): Promise<string> {
  const body = visionGroupingSuggestRequestSchema.parse(payload);
  const response = await requestJson("/v1/collection/vision/grouping/suggest", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": getLocale(),
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(copy.api.visionGrouping.start);
  }

  const parsed = visionSuggestResponseSchema.parse(await response.json());
  return parsed.jobId;
}

function authorized(accessToken: string): HeadersInit {
  return { Authorization: `Bearer ${accessToken}`, "Accept-Language": getLocale() };
}

/** Opens a grouping job that the photos are then uploaded to in batches. */
export async function openVisionGroupingJob(
  accessToken: string,
  payload: VisionGroupingOpenRequest,
): Promise<string> {
  const response = await requestJson("/v1/collection/vision/grouping/jobs", {
    method: "POST",
    headers: authorized(accessToken),
    body: JSON.stringify(visionGroupingOpenRequestSchema.parse(payload)),
  });
  if (!response.ok) {
    throw new Error(copy.api.visionGrouping.start);
  }
  return visionSuggestResponseSchema.parse(await response.json()).jobId;
}

/** Uploads one batch of photos to a grouping job; resolves to the photos the job has. */
export async function appendVisionGroupingPhotos(
  accessToken: string,
  jobId: string,
  payload: VisionGroupingAppendRequest,
): Promise<number> {
  const response = await requestJson(`/v1/collection/vision/grouping/jobs/${jobId}/photos`, {
    method: "POST",
    headers: authorized(accessToken),
    body: JSON.stringify(visionGroupingAppendRequestSchema.parse(payload)),
  });
  if (!response.ok) {
    throw new Error(copy.api.visionGrouping.start);
  }
  return visionGroupingAppendResponseSchema.parse(await response.json()).uploaded;
}

/** Tells a grouping job that no more photos come. */
export async function finishVisionGroupingJob(accessToken: string, jobId: string): Promise<void> {
  const response = await requestJson(`/v1/collection/vision/grouping/jobs/${jobId}/finish`, {
    method: "POST",
    headers: authorized(accessToken),
    body: JSON.stringify({}),
  });
  if (!response.ok) {
    throw new Error(copy.api.visionGrouping.start);
  }
}

export async function fetchVisionGroupingJob(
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
    throw new Error(copy.api.visionGrouping.load);
  }

  return visionJobResponseSchema.parse(await response.json());
}
