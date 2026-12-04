import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { attributeCredits } from "../src/fetch-worker.js";
import {
  assertBasicProxy,
  buildBatchScrapeBody,
  type FetchLike,
  FirecrawlApiError,
  FirecrawlClient,
} from "../src/firecrawl-client.js";
import type { FkaKitCandidate } from "../src/fka-kit-parser.js";
import { parseFkaKitPage } from "../src/fka-kit-parser.js";
import { classifyKitRemainder, parseFkaUrl } from "../src/fka-url.js";
import { canonicalRequestString, signatureHeaderValue, verifySignature } from "../src/hmac.js";
import { canonicalSeasonLabel, identityKey, kitIdentityFrom } from "../src/kit-identity.js";
import { type KitResolver, validateKitCandidate } from "../src/kit-validator.js";
import { MemoryRawStore, rawObjectKeys } from "../src/raw-store.js";

const fixture = (name: string) =>
  readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8");

const INVERNESS_URL =
  "https://www.footballkitarchive.com/inverness-caledonian-thistle-2010-11-away-kit-343176/";

describe("kit identity", () => {
  it("splits variants into gk slot, ordinal and slug", () => {
    expect(kitIdentityFrom("gk", "2")).toEqual({
      type: "gk",
      gkSlot: 2,
      variantSlug: "",
      ordinal: 1,
    });
    expect(kitIdentityFrom("home", "2")).toEqual({
      type: "home",
      gkSlot: 0,
      variantSlug: "",
      ordinal: 2,
    });
    expect(kitIdentityFrom("home", null)).toEqual({
      type: "home",
      gkSlot: 0,
      variantSlug: "",
      ordinal: 1,
    });
    expect(identityKey(kitIdentityFrom("special", "Champions League"))).toContain(
      "champions-league",
    );
  });

  it("normalizes season labels", () => {
    expect(canonicalSeasonLabel("2010-11")).toBe("2010/11");
    expect(canonicalSeasonLabel("2010/2011")).toBe("2010/11");
    expect(canonicalSeasonLabel("2010")).toBe("2010");
    expect(canonicalSeasonLabel("1999-00")).toBe("1999/00");
    expect(canonicalSeasonLabel("junk")).toBeUndefined();
  });
});

describe("FKA URL classification", () => {
  it("parses the Inverness away kit URL", () => {
    const facts = parseFkaUrl(INVERNESS_URL);
    expect(facts).toMatchObject({
      externalId: "343176",
      slugTeam: "inverness-caledonian-thistle",
      seasonLabel: "2010/11",
      itemKind: "kit",
      kitType: "away",
      ignoreReason: null,
    });
  });

  it("classifies goalkeeper, training and merchandise URLs", () => {
    expect(
      parseFkaUrl("https://www.footballkitarchive.com/fc-copenhagen-2012-13-gk-3-kit-208288/"),
    ).toMatchObject({ itemKind: "gk_kit", kitType: "gk", variant: "3" });
    expect(
      parseFkaUrl(
        "https://www.footballkitarchive.com/fc-copenhagen-2012-13-training-shirt-290971/",
      ),
    ).toMatchObject({ itemKind: "training", ignoreReason: "non_kit_training" });
    expect(
      parseFkaUrl(
        "https://www.footballkitarchive.com/fc-copenhagen-2012-13-pre-season-home-kit-131710/",
      ),
    ).toMatchObject({ itemKind: "training" });
  });

  it("keeps competition goalkeeper kits as special (repo convention)", () => {
    expect(classifyKitRemainder("champions-league-gk").type).toBe("special");
    expect(classifyKitRemainder("gk-home").type).toBe("gk");
    expect(classifyKitRemainder("third").type).toBe("third");
  });

  it("rejects non-FKA URLs", () => {
    expect(parseFkaUrl("https://example.com/foo-2010-11-home-kit-1/")).toBeNull();
  });
});

describe("HMAC", () => {
  const secret = "test-secret";
  const body = JSON.stringify({ hello: "world" });
  const ts = 1_800_000_000;
  const payload = canonicalRequestString({
    timestamp: String(ts),
    method: "post",
    pathWithQuery: "/v1/ingest/jobs",
    body,
  });

  it("accepts a valid signature within tolerance", () => {
    const header = signatureHeaderValue(secret, payload);
    expect(header.startsWith("v1=")).toBe(true);
    expect(
      verifySignature({
        secret,
        signature: header,
        timestamp: String(ts),
        payload,
        nowSeconds: ts + 10,
      }),
    ).toMatchObject({ ok: true });
  });

  it("rejects tampering, stale timestamps and missing headers", () => {
    const header = signatureHeaderValue(secret, payload);
    expect(
      verifySignature({
        secret,
        signature: header,
        timestamp: String(ts),
        payload: `${payload}x`,
        nowSeconds: ts,
      }).ok,
    ).toBe(false);
    expect(
      verifySignature({
        secret,
        signature: header,
        timestamp: String(ts),
        payload,
        nowSeconds: ts + 301,
      }).ok,
    ).toBe(false);
    expect(
      verifySignature({
        secret,
        signature: undefined,
        timestamp: String(ts),
        payload,
        nowSeconds: ts,
      }).ok,
    ).toBe(false);
    expect(
      verifySignature({
        secret: "other",
        signature: header,
        timestamp: String(ts),
        payload,
        nowSeconds: ts,
      }).ok,
    ).toBe(false);
  });
});

type Call = { url: string; init?: Parameters<FetchLike>[1] };

function mockFetch(responses: Array<{ status: number; body: unknown }>): {
  fetch: FetchLike;
  calls: Call[];
} {
  const calls: Call[] = [];
  const fetch: FetchLike = async (url, init) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (!next) {
      throw new Error(`Unexpected request ${url}`);
    }
    return {
      status: next.status,
      ok: next.status >= 200 && next.status < 300,
      json: async () => next.body,
      text: async () => JSON.stringify(next.body),
    };
  };
  return { fetch, calls };
}

describe("Firecrawl client (mocked HTTP)", () => {
  it("only ever builds proxy 'basic' requests", () => {
    expect(buildBatchScrapeBody(["https://x/"]).proxy).toBe("basic");
    for (const mode of ["stealth", "enhanced", "auto", undefined]) {
      expect(() => assertBasicProxy(mode)).toThrow();
    }
  });

  it("starts a batch, polls with backoff and follows pagination", async () => {
    const { fetch, calls } = mockFetch([
      { status: 200, body: { success: true, id: "batch-1", invalidURLs: [] } },
      { status: 200, body: { status: "scraping", data: [] } },
      {
        status: 200,
        body: {
          status: "completed",
          creditsUsed: 2,
          data: [
            {
              rawHtml: "<html/>",
              markdown: "# a",
              metadata: { sourceURL: INVERNESS_URL, statusCode: 200 },
            },
          ],
          next: "https://api.firecrawl.dev/v1/batch/scrape/batch-1?skip=1",
        },
      },
      {
        status: 200,
        body: {
          data: [
            {
              markdown: "",
              metadata: {
                sourceURL: "https://www.footballkitarchive.com/x-2010-11-home-kit-1",
                statusCode: 403,
              },
            },
          ],
        },
      },
    ]);
    const sleeps: number[] = [];
    let clock = 0;
    const client = new FirecrawlClient({
      apiKey: "fc-test",
      fetch,
      sleep: async (ms) => {
        sleeps.push(ms);
        clock += ms;
      },
      now: () => clock,
      pollIntervalMs: 100,
      minRequestIntervalMs: 0,
    });
    const result = await client.batchScrape([
      INVERNESS_URL,
      "https://www.footballkitarchive.com/x-2010-11-home-kit-1/",
    ]);
    expect(result.documents).toHaveLength(2);
    expect(result.documents[1]?.sourceUrl).toBe(
      "https://www.footballkitarchive.com/x-2010-11-home-kit-1/",
    );
    expect(result.documents[1]?.statusCode).toBe(403);
    expect(sleeps).toContain(100);
    const start = calls[0];
    expect(start?.url).toBe("https://api.firecrawl.dev/v1/batch/scrape");
    const body = JSON.parse(start?.init?.body ?? "{}");
    expect(body.proxy).toBe("basic");
    expect(body).not.toHaveProperty("headers");
    for (const call of calls) {
      const headerNames = Object.keys(call.init?.headers ?? {}).map((h) => h.toLowerCase());
      expect(headerNames).not.toContain("cookie");
    }
    expect(attributeCredits(result).get(INVERNESS_URL)).toBe(1);
  });

  it("surfaces 429 as a retryable error without leaking the key", async () => {
    const { fetch } = mockFetch([{ status: 429, body: { error: "rate limited" } }]);
    const client = new FirecrawlClient({ apiKey: "fc-secret-key", fetch, minRequestIntervalMs: 0 });
    const error = await client.batchScrape([INVERNESS_URL]).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(FirecrawlApiError);
    if (!(error instanceof FirecrawlApiError)) return;
    expect(error.httpStatus).toBe(429);
    expect(error.retryAfterSeconds).toBeGreaterThan(0);
    expect(error.message).not.toContain("fc-secret-key");
  });

  it("throttles consecutive requests", async () => {
    const { fetch } = mockFetch([
      { status: 200, body: { id: "b" } },
      { status: 200, body: { status: "completed", data: [] } },
    ]);
    const sleep = vi.fn(async () => undefined);
    const client = new FirecrawlClient({
      apiKey: "k",
      fetch,
      sleep,
      now: () => 0,
      minRequestIntervalMs: 500,
    });
    await client.batchScrape([INVERNESS_URL]);
    expect(sleep).toHaveBeenCalledWith(500);
  });
});

describe("raw store", () => {
  it("stores content-addressed objects", async () => {
    const store = new MemoryRawStore();
    const keys = rawObjectKeys("fka", "abc");
    expect(keys).toEqual({ html: "raw/fka/abc.html", markdown: "raw/fka/abc.md" });
    await store.put(keys.html, "<html/>");
    expect(store.objects.get(keys.html)).toBe("<html/>");
  });
});

describe("FkaKitParser", () => {
  it("only takes the kit's own images from a real Firecrawl capture (not related-kit grids)", () => {
    const outcome = parseFkaKitPage({
      url: "https://www.footballkitarchive.com/odense-boldklub-2025-26-away-kit-414053/",
      markdown: fixture("fka-odense-boldklub-2025-26-away-kit-414053.md"),
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const images = [outcome.candidate.imageUrl, ...outcome.candidate.extraImageUrls];
    expect(images[0]).toBe(
      "https://www.footballkitarchive.com/cdn/2025/09/24/o6VMNsluxNw7BQ4/odense-boldklub-2025-26-away-kit.jpg",
    );
    // Full size (not -small), and only this page's own images.
    expect(images.length).toBeLessThanOrEqual(6);
    for (const url of images) {
      expect(url).not.toMatch(/-small[./]/);
      expect(url).toContain("odense-boldklub-2025-26-away-kit.jpg");
    }
  });

  it("parses the (reconstructed) Inverness 2010-11 away markdown", () => {
    const outcome = parseFkaKitPage({
      url: INVERNESS_URL,
      markdown: fixture("fka-inverness-caledonian-thistle-2010-11-away-kit-343176.md"),
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const kit = outcome.candidate;
    expect(kit).toMatchObject({
      fkaKitId: "343176",
      teamName: "Inverness Caledonian Thistle",
      fkaTeamId: "t1001",
      fkaTeamSlug: "inverness-caledonian-thistle",
      seasonLabel: "2010/11",
      pageSeasonLabel: "2010/11",
      pageType: "away",
      manufacturerName: "Erreà",
      fkaManufacturerId: "b2001",
      sponsorName: null,
      primaryColorHex: "FFFFFF",
      imageUrl: "https://cdn.footballkitarchive.com/2025/01/12/ICT1011AwayFull.jpg",
    });
    expect(kit.identity).toEqual({ type: "away", gkSlot: 0, variantSlug: "", ordinal: 1 });
    expect(kit.competitions.map((c) => [c.name, c.fkaId])).toEqual([
      ["Scottish Premier League", "l3001"],
      ["Scottish Cup", "l3002"],
    ]);
    // Logos and "-small" thumbnails are not kit images.
    expect(kit.extraImageUrls).toEqual([]);
  });

  it("parses the FC Copenhagen HTML fixture with a short season", () => {
    const outcome = parseFkaKitPage({
      url: "https://www.footballkitarchive.com/fc-copenhagen-2010-11-home-kit-29975/",
      rawHtml: fixture("fka-fc-copenhagen-2010-11-home-kit.html"),
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.candidate).toMatchObject({
      pageSeasonLabel: "2010/11",
      pageType: "home",
      manufacturerName: "Kappa",
      sponsorName: "Carlsberg",
      releasedOn: "2010-07-01",
      imageUrl: "https://cdn.footballkitarchive.com/2021/07/04/6BRVH8Hy1F8md50.jpg",
    });
    expect(outcome.candidate.extraImageUrls).toHaveLength(3);
  });

  it("detects challenge pages and non-kit pages", () => {
    expect(
      parseFkaKitPage({
        url: INVERNESS_URL,
        rawHtml: "<html><title>Just a moment...</title></html>",
      }),
    ).toMatchObject({ ok: false, code: "challenge_page" });
    expect(parseFkaKitPage({ url: INVERNESS_URL, markdown: "# Hello" })).toMatchObject({
      ok: false,
      code: "not_a_kit_page",
    });
    expect(parseFkaKitPage({ url: INVERNESS_URL })).toMatchObject({
      ok: false,
      code: "empty_page",
    });
    expect(parseFkaKitPage({ url: "https://example.com/x", markdown: "x" })).toMatchObject({
      ok: false,
      code: "bad_url",
    });
  });
});

describe("KitValidator", () => {
  const candidate = (): FkaKitCandidate => {
    const outcome = parseFkaKitPage({
      url: INVERNESS_URL,
      markdown: fixture("fka-inverness-caledonian-thistle-2010-11-away-kit-343176.md"),
    });
    if (!outcome.ok) throw new Error("fixture did not parse");
    return outcome.candidate;
  };
  const resolver = (overrides: Partial<KitResolver> = {}): KitResolver => ({
    organizationByFkaTeam: async () => "org-ict",
    seasonByLabel: async (label) => (label === "2010/11" ? "season-1011" : null),
    competitionByFka: async (ref) => (ref.name === "Scottish Cup" ? "comp-cup" : null),
    manufacturerByFka: async () => "brand-errea",
    kitByFkaId: async () => null,
    kitByIdentity: async () => null,
    ...overrides,
  });
  const context = {
    sourceUrlId: "su-1",
    registryExternalId: "343176",
    match: {
      organizationId: "org-ict",
      organizationSeasonId: "os-1",
      expectedType: "away" as const,
      expectedGkSlot: 0,
      expectedVariantSlug: "",
      expectedOrdinal: 1,
    },
  };

  it("accepts the Inverness kit and warns about the unmapped competition", async () => {
    const result = await validateKitCandidate(candidate(), context, resolver());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.resolved).toMatchObject({
      organizationId: "org-ict",
      seasonId: "season-1011",
      competitionIds: ["comp-cup"],
      manufacturerId: "brand-errea",
      existingKitId: null,
    });
    expect(result.findings.map((f) => f.code)).toEqual(["unmapped_competition"]);
  });

  it("does not warn about a competition or manufacturer Staff mapped as dropped", async () => {
    const result = await validateKitCandidate(
      candidate(),
      context,
      resolver({
        manufacturerByFka: async () => null,
        isDropped: async () => true,
      }),
    );
    expect(result.ok).toBe(true);
    expect(result.findings.map((f) => f.code)).toEqual([]);

    const notDropped = await validateKitCandidate(
      candidate(),
      context,
      resolver({ manufacturerByFka: async () => null, isDropped: async () => false }),
    );
    expect(notDropped.findings.map((f) => f.code).sort()).toEqual([
      "unmapped_competition",
      "unmapped_manufacturer",
    ]);
  });

  it("blocks type mismatches against the CSV, org conflicts and missing images", async () => {
    const wrongType = await validateKitCandidate(
      candidate(),
      { ...context, match: { ...context.match, expectedType: "home" } },
      resolver(),
    );
    expect(wrongType.ok).toBe(false);
    expect(wrongType.findings.map((f) => f.code)).toContain("type_mismatch");

    const conflict = await validateKitCandidate(
      candidate(),
      context,
      resolver({ organizationByFkaTeam: async () => "org-other" }),
    );
    expect(conflict.findings.map((f) => f.code)).toContain("organization_conflict");

    const noImage = await validateKitCandidate(
      { ...candidate(), imageUrl: null },
      context,
      resolver(),
    );
    expect(noImage.findings.map((f) => f.code)).toContain("missing_image");
  });

  it("blocks id mismatches, unknown seasons and duplicate identities", async () => {
    const wrongId = await validateKitCandidate(
      candidate(),
      { ...context, registryExternalId: "1" },
      resolver(),
    );
    expect(wrongId.findings.map((f) => f.code)).toContain("id_mismatch");

    const noSeason = await validateKitCandidate(
      candidate(),
      context,
      resolver({ seasonByLabel: async () => null }),
    );
    expect(noSeason.findings.map((f) => f.code)).toContain("unknown_season");

    const duplicate = await validateKitCandidate(
      candidate(),
      context,
      resolver({ kitByIdentity: async () => ({ kitId: "kit-1", fkaIds: ["999"] }) }),
    );
    expect(duplicate.findings.map((f) => f.code)).toContain("duplicate_key");
  });
});

describe("r2 env file and lane buckets", () => {
  it("parses a dotenv file and applies only R2 keys, overriding when asked", async () => {
    const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { applyR2EnvFile, parseEnvFile } = await import("../src/r2-env.js");
    const parsed = parseEnvFile(
      '# comment\nexport R2_BUCKET=kc-development\nR2_ACCESS_KEY_ID="abc"\nOTHER_SECRET=nope\n',
    );
    expect(parsed.get("R2_BUCKET")).toBe("kc-development");
    expect(parsed.get("R2_ACCESS_KEY_ID")).toBe("abc");
    expect(parsed.has("OTHER_SECRET")).toBe(true);
    const dir = mkdtempSync(join(tmpdir(), "r2-env-"));
    const file = join(dir, ".env.r2");
    writeFileSync(
      file,
      "R2_BUCKET=kc-development\nR2_ACCESS_KEY_ID=from-file\nR2_SECRET_ACCESS_KEY=file-secret\nOTHER=ignore\n",
    );
    const env: NodeJS.ProcessEnv = { R2_ACCESS_KEY_ID: "from-process" };
    const applied = applyR2EnvFile(file, env, { override: true });
    expect(applied).toEqual(
      expect.arrayContaining(["R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"]),
    );
    expect(applied).not.toContain("OTHER");
    expect(env.R2_ACCESS_KEY_ID).toBe("from-file");
    expect(env.R2_BUCKET).toBe("kc-development");
    expect(env.OTHER).toBeUndefined();
    const keep: NodeJS.ProcessEnv = { R2_ACCESS_KEY_ID: "from-process" };
    applyR2EnvFile(file, keep, { override: false });
    expect(keep.R2_ACCESS_KEY_ID).toBe("from-process");
    expect(keep.R2_BUCKET).toBe("kc-development");
    rmSync(dir, { recursive: true, force: true });
  });

  it("allows development and staging buckets and refuses production by default", async () => {
    const { assertIngestBucket } = await import("../src/r2-env.js");
    expect(assertIngestBucket("kc-development")).toBe("kc-development");
    expect(assertIngestBucket("kc-staging")).toBe("kc-staging");
    expect(() => assertIngestBucket("kc-production")).toThrow(/production bucket/);
    expect(
      assertIngestBucket("kc-production", "bucket", { INGEST_ALLOW_PRODUCTION_BUCKET: "true" }),
    ).toBe("kc-production");
    expect(() => assertIngestBucket("fja-cv-eu")).toThrow(/kc-development or kc-staging/);
    expect(() => assertIngestBucket("")).toThrow(/is not set/);
  });
});
