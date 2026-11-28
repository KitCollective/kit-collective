import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { assertIngestBucket, r2EndpointFromEnv } from "./r2-env.js";

/** Lager til rå HTML og markdown. Nøgler er indholdsadresserede, så intet overskrives. */
export interface RawStore {
  put(key: string, body: string, contentType: string): Promise<void>;
  get(key: string): Promise<string | null>;
  exists(key: string): Promise<boolean>;
}

export function rawObjectKeys(source: string, sha256: string): { html: string; markdown: string } {
  return {
    html: `raw/${source}/${sha256}.html`,
    markdown: `raw/${source}/${sha256}.md`,
  };
}

export class MemoryRawStore implements RawStore {
  readonly objects = new Map<string, string>();

  async put(key: string, body: string): Promise<void> {
    if (!this.objects.has(key)) {
      this.objects.set(key, body);
    }
  }

  async get(key: string): Promise<string | null> {
    return this.objects.get(key) ?? null;
  }

  async exists(key: string): Promise<boolean> {
    return this.objects.has(key);
  }
}

/**
 * R2 via S3-API'et, samme miljøvariabler som seed/fkapi (R2_ENDPOINT, R2_ACCESS_KEY_ID,
 * R2_SECRET_ACCESS_KEY). Rå sider lægges i INGEST_RAW_BUCKET (standard: R2_BUCKET).
 */
export class R2RawStore implements RawStore {
  private readonly client: S3Client;

  constructor(
    private readonly bucket: string,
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

  static fromEnv(): R2RawStore {
    // Tom streng (fx fra compose) tæller som ikke sat.
    const bucket = process.env.INGEST_RAW_BUCKET || process.env.R2_BUCKET || "";
    const missing = ["R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"].filter(
      (name) => !process.env[name],
    );
    if (!r2EndpointFromEnv()) {
      missing.push("R2_ENDPOINT or R2_ACCOUNT_ID");
    }
    if (!bucket) {
      missing.push("INGEST_RAW_BUCKET or R2_BUCKET");
    }
    if (missing.length > 0 || !bucket) {
      throw new Error(`Raw store not configured; missing ${missing.join(", ")}.`);
    }
    return new R2RawStore(assertIngestBucket(bucket, "INGEST_RAW_BUCKET or R2_BUCKET"));
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return true;
    } catch {
      return false;
    }
  }

  async put(key: string, body: string, contentType: string): Promise<void> {
    if (await this.exists(key)) {
      return;
    }
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  async get(key: string): Promise<string | null> {
    try {
      const out = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      return out.Body ? await out.Body.transformToString("utf8") : null;
    } catch {
      return null;
    }
  }
}
