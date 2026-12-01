export type SentinelDetection = {
  sentinelId: string;
  kind: string;
  userId: string | null;
  summary: string;
  detectedAt: Date;
};

/** Sentinel gave no list. The message is a sentence Staff can read. */
export class SentinelUnavailableError extends Error {}

export type SentinelAdapter = {
  /** Throws `SentinelUnavailableError`: an empty list means Sentinel detected nothing. */
  listDetections(): Promise<SentinelDetection[]>;
};
