import type { AuthDetectionSeverity } from "@kit/domain";

export type SentinelDetection = {
  sentinelId: string;
  kind: string;
  userId: string | null;
  summary: string;
  /** Sentinel's rating when it is one of `AUTH_DETECTION_SEVERITIES`, else null. */
  severity: AuthDetectionSeverity | null;
  detectedAt: Date;
};

/** Sentinel gave no list. The message is a sentence Staff can read. */
export class SentinelUnavailableError extends Error {}

export type SentinelAdapter = {
  /** Throws `SentinelUnavailableError`: an empty list means Sentinel detected nothing. */
  listDetections(): Promise<SentinelDetection[]>;
};
