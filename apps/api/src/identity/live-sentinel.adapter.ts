import { authSecurityDetectionSchema } from "@kit/api-contract";
import { AUTH_DETECTION_SEVERITIES, type AuthDetectionSeverity } from "@kit/domain";
import {
  type SentinelAdapter,
  type SentinelDetection,
  SentinelUnavailableError,
} from "./sentinel.adapter.js";

const SENTINEL_TIMEOUT_MS = 10_000;

const userIdSchema = authSecurityDetectionSchema.shape.userId;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function readSeverity(value: unknown): AuthDetectionSeverity | null {
  const named = readString(value)?.toLowerCase();
  return AUTH_DETECTION_SEVERITIES.find((severity) => severity === named) ?? null;
}

function parseDetection(value: unknown): SentinelDetection | null {
  if (!isRecord(value)) {
    return null;
  }
  const sentinelId = readString(value.sentinelId) ?? readString(value.id);
  const kind = readString(value.kind) ?? readString(value.type);
  const summary = readString(value.summary) ?? readString(value.message) ?? kind;
  const detectedAtRaw = readString(value.detectedAt) ?? readString(value.createdAt);
  if (!sentinelId || !kind || !summary || !detectedAtRaw) {
    return null;
  }
  const detectedAt = new Date(detectedAtRaw);
  if (Number.isNaN(detectedAt.getTime())) {
    return null;
  }
  const userId = userIdSchema.safeParse(value.userId).data ?? null;
  return {
    sentinelId,
    kind,
    userId,
    summary,
    severity: readSeverity(value.severity),
    detectedAt,
  };
}

async function fetchDetections(url: string, apiKey: string): Promise<unknown> {
  try {
    const response = await fetch(url, {
      headers: { authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(SENTINEL_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new SentinelUnavailableError(`Sentinel answered ${response.status}.`);
    }
    const body: unknown = await response.json();
    return body;
  } catch (error) {
    if (error instanceof SentinelUnavailableError) {
      throw error;
    }
    throw new SentinelUnavailableError("Sentinel could not be read.", { cause: error });
  }
}

/** Pulls Sentinel detections. Needs `BETTER_AUTH_API_KEY`. */
export class LiveSentinelAdapter implements SentinelAdapter {
  async listDetections(): Promise<SentinelDetection[]> {
    const apiKey = process.env.BETTER_AUTH_API_KEY?.trim();
    if (!apiKey) {
      throw new SentinelUnavailableError("Sentinel is not connected.");
    }

    const origin = (
      process.env.BETTER_AUTH_SENTINEL_URL?.trim() || "https://api.better-auth.com"
    ).replace(/\/$/, "");

    const body = await fetchDetections(`${origin}/sentinel/detections`, apiKey);
    const rows = Array.isArray(body) ? body : isRecord(body) ? body.detections : null;
    if (!Array.isArray(rows)) {
      throw new SentinelUnavailableError("Sentinel answered without detections.");
    }
    return rows
      .map((row) => parseDetection(row))
      .filter((row): row is SentinelDetection => row !== null);
  }
}
