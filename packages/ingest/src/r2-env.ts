import { readFileSync } from "node:fs";

/**
 * Environment keys that may be read from a dedicated R2 env file (e.g. ops/.env.r2 or
 * the gitignored repo .env). No other secrets are pulled along.
 */
export const R2_ENV_KEYS = [
  "R2_ENDPOINT",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
  "INGEST_RAW_BUCKET",
  "INGEST_IMAGE_BUCKET",
] as const;

export type R2EnvKey = (typeof R2_ENV_KEYS)[number];

/** Development and staging buckets. Production requires an explicit flag. */
export const INGEST_LANE_BUCKETS = ["kc-development", "kc-staging"] as const;
export const INGEST_PRODUCTION_BUCKET = "kc-production";

/** Reads KEY=VALUE lines; values are never logged. */
export function parseEnvFile(contents: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const cut = line.startsWith("export ") ? line.slice("export ".length).trim() : line;
    const eq = cut.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    const key = cut.slice(0, eq).trim();
    let value = cut.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) {
      out.set(key, value);
    }
  }
  return out;
}

/**
 * Reads R2_* and INGEST_*_BUCKET keys from an env file into process.env.
 * `override` (default true, since the path is set on purpose) so that a wrong key set
 * in the process environment does not win over the file. Returns the keys that were set
 * (never the values).
 */
export function applyR2EnvFile(
  path: string,
  env: NodeJS.ProcessEnv = process.env,
  opts: { override?: boolean } = {},
): string[] {
  const override = opts.override !== false;
  const parsed = parseEnvFile(readFileSync(path, "utf8"));
  const applied: string[] = [];
  for (const key of R2_ENV_KEYS) {
    const value = parsed.get(key);
    if (value === undefined || value === "") {
      continue;
    }
    if (!override && env[key]) {
      continue;
    }
    env[key] = value;
    applied.push(key);
  }
  return applied;
}

/**
 * R2_ENDPOINT, or https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com.
 * The value is returned to the caller (the S3 client); it must not be logged, because
 * the endpoint usually contains the account id.
 */
export function r2EndpointFromEnv(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.R2_ENDPOINT) {
    return env.R2_ENDPOINT;
  }
  return env.R2_ACCOUNT_ID ? `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : null;
}

export function ingestBucketFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  prefer: "raw" | "image" | "either" = "either",
): string {
  const raw = env.INGEST_RAW_BUCKET || "";
  const image = env.INGEST_IMAGE_BUCKET || "";
  const shared = env.R2_BUCKET || "";
  const bucket =
    prefer === "raw"
      ? raw || shared
      : prefer === "image"
        ? image || shared
        : raw || image || shared;
  return assertIngestBucket(
    bucket,
    prefer === "either" ? "R2_BUCKET" : `INGEST_${prefer.toUpperCase()}_BUCKET or R2_BUCKET`,
    env,
  );
}

/** Rejects the production bucket unless INGEST_ALLOW_PRODUCTION_BUCKET=true. */
export function assertIngestBucket(
  name: string,
  label = "bucket",
  env: NodeJS.ProcessEnv = process.env,
): string {
  if (!name) {
    throw new Error(`${label} is not set`);
  }
  if (INGEST_LANE_BUCKETS.some((bucket) => bucket === name)) {
    return name;
  }
  if (name === INGEST_PRODUCTION_BUCKET) {
    if (env.INGEST_ALLOW_PRODUCTION_BUCKET === "true") {
      return name;
    }
    throw new Error(
      `${label} is the production bucket; ingest refuses it unless INGEST_ALLOW_PRODUCTION_BUCKET=true`,
    );
  }
  throw new Error(`${label} must be kc-development or kc-staging`);
}

/** Whether R2 is fully configured (endpoint + keys + lane bucket). */
export function r2StoreConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(
    r2EndpointFromEnv(env) &&
      env.R2_ACCESS_KEY_ID &&
      env.R2_SECRET_ACCESS_KEY &&
      (env.INGEST_RAW_BUCKET || env.INGEST_IMAGE_BUCKET || env.R2_BUCKET),
  );
}
