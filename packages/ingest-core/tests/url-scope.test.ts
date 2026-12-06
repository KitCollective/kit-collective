import type { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createIngestJob } from "../src/jobs.js";
import { freshDatabase } from "./test-database.js";

const REGISTERED = "https://www.example.test/away-shirt-101/";
const IGNORED = "https://www.example.test/training-top-102/";
const UNREGISTERED = "https://www.example.test/home-shirt-103/";

/** A job over page addresses reads the registry; it knows nothing about how an address is built. */
describe("a job scoped to page addresses", () => {
  let pool: Pool;
  const ids = new Map<string, string>();

  async function register(url: string, externalId: string, ignoreReason: string | null) {
    const slug = new URL(url).pathname.replaceAll("/", "");
    const result = await pool.query<{ id: string }>(
      `INSERT INTO source_url
         (source, external_id, url, slug, slug_stem, item_kind, status, ignore_reason,
          last_seen_in_sitemap_at)
       VALUES ('fka', $1, $2, $3, $3, 'kit', $4, $5, '2000-01-01') RETURNING id`,
      [externalId, url, slug, ignoreReason ? "ignored" : "new", ignoreReason],
    );
    ids.set(url, result.rows[0]?.id ?? "");
  }

  const plan = (urls: string[]) =>
    createIngestJob(pool, { scope: { kind: "urls", urls }, mode: "fetch", dryRun: true });

  const registrySize = async () =>
    (await pool.query<{ n: number }>("SELECT count(*)::int AS n FROM source_url")).rows[0]?.n;

  beforeAll(async () => {
    pool = await freshDatabase();
    await register(REGISTERED, "101", null);
    await register(IGNORED, "102", "non_kit_training");
  });

  afterAll(async () => {
    await pool?.end();
  });

  it("takes a registered page under every spelling of its address", async () => {
    for (const spelling of [
      REGISTERED,
      "https://example.test/away-shirt-101",
      "  http://www.example.test/Away-Shirt-101/?ref=list#top ",
    ]) {
      expect(await plan([spelling]), spelling).toMatchObject({ itemTotal: 1, unknownUrls: [] });
    }
  });

  it("counts one page once, however often it is named", async () => {
    expect(await plan([REGISTERED, "https://example.test/away-shirt-101/"])).toMatchObject({
      itemTotal: 1,
    });
  });

  it("leaves an ignored page out without calling it unknown", async () => {
    expect(await plan([IGNORED])).toMatchObject({ itemTotal: 0, unknownUrls: [] });
  });

  it("reports an unregistered address, and text that is no address, without registering them", async () => {
    const summary = await plan([REGISTERED, UNREGISTERED, "not an address"]);
    expect(summary).toMatchObject({
      itemTotal: 1,
      unknownUrls: [UNREGISTERED, "not an address"],
    });
    await expect(
      createIngestJob(pool, { scope: { kind: "url", url: UNREGISTERED }, mode: "fetch" }),
    ).rejects.toMatchObject({ code: "empty_scope" });
    expect(await registrySize()).toBe(2);
  });

  it("marks the page as seen when a job takes it, and not on a dry run", async () => {
    const seen = async () =>
      (
        await pool.query<{ year: number }>(
          "SELECT extract(year FROM last_seen_in_sitemap_at)::int AS year FROM source_url WHERE id = $1",
          [ids.get(REGISTERED)],
        )
      ).rows[0]?.year;
    await plan([REGISTERED]);
    expect(await seen()).toBe(2000);
    const job = await createIngestJob(pool, {
      scope: { kind: "url", url: REGISTERED },
      mode: "fetch",
    });
    expect(job.itemTotal).toBe(1);
    expect(await seen()).toBeGreaterThan(2000);
  });
});
