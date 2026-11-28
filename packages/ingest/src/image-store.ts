import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

/** Lager til kitbilleder (binære). Nøglen indeholder sha256, så intet overskrives. */
export interface ImageStore {
  /** Returnerer true, hvis objektet blev skrevet, false hvis det allerede fandtes. */
  put(key: string, body: Uint8Array, contentType: string): Promise<boolean>;
  exists(key: string): Promise<boolean>;
}

/** R2-nøgle: kits/fka/{fka_kit_id}/{sha256}.{ext} */
export function kitImageObjectKey(fkaKitId: string, sha256: string, ext: string): string {
  return `kits/fka/${fkaKitId}/${sha256}.${ext}`;
}

export class MemoryImageStore implements ImageStore {
  readonly objects = new Map<string, { body: Uint8Array; contentType: string }>();

  async put(key: string, body: Uint8Array, contentType: string): Promise<boolean> {
    if (this.objects.has(key)) {
      return false;
    }
    this.objects.set(key, { body, contentType });
    return true;
  }

  async exists(key: string): Promise<boolean> {
    return this.objects.has(key);
  }
}

/** R2_ENDPOINT, eller afledt af R2_ACCOUNT_ID (samme konvention som resten af repoet). */
export function r2EndpointFromEnv(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.R2_ENDPOINT) {
    return env.R2_ENDPOINT;
  }
  return env.R2_ACCOUNT_ID ? `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : null;
}

/**
 * Billeder lægges i laneens egen bucket: INGEST_IMAGE_BUCKET, ellers R2_BUCKET
 * (development = kc-development). Aldrig i en anden lanes bucket.
 */
export class R2ImageStore implements ImageStore {
  private readonly client: S3Client;

  constructor(
    readonly bucket: string,
    client?: S3Client,
  ) {
    this.client =
      client ??
      new S3Client({
        region: "auto",
        endpoint: r2EndpointFromEnv() ?? undefined,
        credentials: {
          accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
          secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
        },
        forcePathStyle: true,
      });
  }

  static fromEnv(): R2ImageStore {
    const bucket = process.env.INGEST_IMAGE_BUCKET || process.env.R2_BUCKET || "";
    const missing = ["R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"].filter((n) => !process.env[n]);
    if (!r2EndpointFromEnv()) {
      missing.push("R2_ENDPOINT or R2_ACCOUNT_ID");
    }
    if (!bucket) {
      missing.push("INGEST_IMAGE_BUCKET or R2_BUCKET");
    }
    if (missing.length > 0) {
      throw new Error(`Image store not configured; missing ${missing.join(", ")}.`);
    }
    return new R2ImageStore(bucket);
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return true;
    } catch {
      return false;
    }
  }

  async put(key: string, body: Uint8Array, contentType: string): Promise<boolean> {
    if (await this.exists(key)) {
      return false;
    }
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }),
    );
    return true;
  }
}
