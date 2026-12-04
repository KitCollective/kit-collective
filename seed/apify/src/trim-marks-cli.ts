import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createDb, SEED_CREATE_DB_OPTIONS } from "@kit/db";
import { imageContentTypeOrDefault } from "@kit/seed-shared";
import {
  formatTrimMarksRow,
  type MarkEntityType,
  type MarkObjectStore,
  trimExistingMarks,
} from "./trim-marks.js";

const ENTITY_TYPES: MarkEntityType[] = ["club", "league", "national_team", "honour"];
const R2_HOST_SUFFIX = ".r2.cloudflarestorage.com";

function isMarkEntityType(value: string): value is MarkEntityType {
  return ENTITY_TYPES.some((type) => type === value);
}

export interface TrimMarksCliArgs {
  write: boolean;
  databaseUrl: string;
  entityTypes?: MarkEntityType[];
}

export const TRIM_MARKS_USAGE =
  "Usage: trim-marks --database-url <url> [--type club,league,national_team,honour] [--write]\n" +
  "Dry-run by default. Reads R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY.";

export function parseTrimMarksArgs(argv: string[]): TrimMarksCliArgs {
  let write = false;
  let databaseUrl = "";
  let entityTypes: MarkEntityType[] | undefined;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--write") {
      write = true;
    } else if (arg === "--database-url") {
      databaseUrl = argv[++i] ?? "";
    } else if (arg === "--type") {
      const types = (argv[++i] ?? "").split(",").filter(Boolean);
      const known = types.filter(isMarkEntityType);
      if (types.length === 0 || known.length !== types.length) {
        const unknown = types.filter((t) => !isMarkEntityType(t));
        throw new Error(`Unknown --type ${unknown.join(",") || "(empty)"}\n${TRIM_MARKS_USAGE}`);
      }
      entityTypes = known;
    } else if (arg !== "--") {
      throw new Error(`Unknown argument ${arg}\n${TRIM_MARKS_USAGE}`);
    }
  }
  if (!databaseUrl) {
    throw new Error(`--database-url is required\n${TRIM_MARKS_USAGE}`);
  }
  return { write, databaseUrl, entityTypes };
}

/** The lane's Cloudflare R2 bucket. Refuses any endpoint that is not R2. */
export function createR2MarkStore(env: NodeJS.ProcessEnv = process.env): {
  bucket: string;
  store: MarkObjectStore;
} {
  const endpoint = env.R2_ENDPOINT?.trim();
  const bucket = env.R2_BUCKET?.trim();
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim();
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "R2 credentials missing. Set R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY.",
    );
  }
  if (!new URL(endpoint).hostname.endsWith(R2_HOST_SUFFIX)) {
    throw new Error(`R2_ENDPOINT must be a Cloudflare R2 endpoint (*${R2_HOST_SUFFIX}).`);
  }
  const client = new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true,
  });
  return {
    bucket,
    store: {
      async getObject(key) {
        try {
          const out = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
          return out.Body ? await out.Body.transformToByteArray() : undefined;
        } catch (error: unknown) {
          if (error instanceof Error && error.name === "NoSuchKey") {
            return undefined;
          }
          throw error;
        }
      },
      async putObject(key, bytes) {
        await client.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: bytes,
            ContentType: imageContentTypeOrDefault(bytes),
          }),
        );
      },
    },
  };
}

function print(line: string): void {
  process.stdout.write(`${line}\n`);
}

export async function runTrimMarksCli(argv: string[]): Promise<void> {
  const args = parseTrimMarksArgs(argv);
  const { bucket, store } = createR2MarkStore();
  const database = new URL(args.databaseUrl).pathname.replace(/^\//, "");
  print(
    `trim-marks ${args.write ? "WRITE" : "dry-run"} bucket=${bucket} database=${database} types=${
      args.entityTypes?.join(",") ?? "all"
    }`,
  );
  const { db, pool } = createDb(args.databaseUrl, SEED_CREATE_DB_OPTIONS);
  try {
    const report = await trimExistingMarks({
      db,
      store,
      write: args.write,
      entityTypes: args.entityTypes,
      onRow: (row) => print(formatTrimMarksRow(row)),
    });
    const skipped = Object.entries(report.totals.skipped)
      .map(([reason, count]) => `${reason}=${count}`)
      .join(" ");
    print(
      `total marks=${report.totals.marks} ${args.write ? "trimmed" : "would_trim"}=${
        report.totals.trimmed
      } skipped: ${skipped || "none"}${args.write ? "" : " (dry-run: nothing written)"}`,
    );
  } finally {
    await pool.end();
  }
}
