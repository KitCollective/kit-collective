/**
 * Minimal Firecrawl v1-klient til batch-scrape. Kun almindelig tilstand (proxy "basic"):
 * stealth, enhanced og auto er bevidst ikke mulige, og der sendes aldrig cookies eller egne headere
 * til målsiden. Nøglen læses kun af worker-processen og logges aldrig.
 */

export const FIRECRAWL_DEFAULT_BASE_URL = "https://api.firecrawl.dev";
/** Den eneste tilladte proxy-tilstand. */
export const FIRECRAWL_PROXY_MODE = "basic" as const;

export type FetchLike = (
  input: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal },
) => Promise<{ status: number; ok: boolean; json(): Promise<unknown>; text(): Promise<string> }>;

export type FirecrawlDocument = {
  /** Den URL, vi bad om (metadata.sourceURL), normaliseret med afsluttende skråstreg. */
  sourceUrl: string;
  statusCode: number | null;
  rawHtml: string | null;
  markdown: string | null;
  title: string | null;
  scrapeId: string | null;
  error: string | null;
  /** Credits for netop denne side, hvis Firecrawl oplyser det pr. dokument. */
  creditsUsed: number | null;
};

export type FirecrawlBatchResult = {
  batchId: string;
  status: string;
  creditsUsed: number | null;
  documents: FirecrawlDocument[];
  invalidUrls: string[];
};

export class FirecrawlApiError extends Error {
  constructor(
    message: string,
    readonly httpStatus: number,
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(message);
    this.name = "FirecrawlApiError";
  }
}

export type FirecrawlClientOptions = {
  apiKey: string;
  baseUrl?: string;
  fetch?: FetchLike;
  /** Pause mellem statusforespørgsler (ms); fordobles op til maxPollIntervalMs. */
  pollIntervalMs?: number;
  maxPollIntervalMs?: number;
  /** Opgiv en batch efter så lang tid (ms). */
  batchTimeoutMs?: number;
  /** Mindste afstand mellem to kald til Firecrawl (ms) — global rate limit. */
  minRequestIntervalMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
};

function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    parsed.search = "";
    if (!parsed.pathname.endsWith("/")) {
      parsed.pathname = `${parsed.pathname}/`;
    }
    parsed.hostname = parsed.hostname.toLowerCase();
    return parsed.toString();
  } catch {
    return url;
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  // SAFETY: typeof "object" og ikke null er tjekket; felterne læses derefter enkeltvis med type-tjek.
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

/** Global fetch tilpasset FetchLike uden type-cast. */
export const defaultFetch: FetchLike = (input, init) => fetch(input, init);

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Afviser alt andet end "basic" — også hvis nogen senere forsøger at sende en anden værdi ind. */
export function assertBasicProxy(proxy: unknown): asserts proxy is typeof FIRECRAWL_PROXY_MODE {
  if (proxy !== FIRECRAWL_PROXY_MODE) {
    throw new Error(`Firecrawl proxy mode "${String(proxy)}" is not allowed; only "basic".`);
  }
}

export function buildBatchScrapeBody(urls: string[]): Record<string, unknown> {
  const body = {
    urls,
    formats: ["rawHtml", "markdown"],
    onlyMainContent: false,
    proxy: FIRECRAWL_PROXY_MODE,
    ignoreInvalidURLs: true,
  };
  assertBasicProxy(body.proxy);
  return body;
}

export class FirecrawlClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;
  private lastRequestAt = 0;

  constructor(private readonly options: FirecrawlClientOptions) {
    if (!options.apiKey) {
      throw new Error("FIRECRAWL_API_KEY is required for the fetch worker.");
    }
    this.baseUrl = (options.baseUrl ?? FIRECRAWL_DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.fetchImpl = options.fetch ?? defaultFetch;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.now = options.now ?? (() => Date.now());
  }

  private async throttle(): Promise<void> {
    const gap = this.options.minRequestIntervalMs ?? 1000;
    const wait = this.lastRequestAt + gap - this.now();
    if (wait > 0) {
      await this.sleep(wait);
    }
    this.lastRequestAt = this.now();
  }

  private async request(method: string, url: string, body?: unknown): Promise<unknown> {
    await this.throttle();
    const response = await this.fetchImpl(url, {
      method,
      headers: {
        Authorization: `Bearer ${this.options.apiKey}`,
        "Content-Type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) {
      let detail = "";
      try {
        detail = asString(asRecord(await response.json()).error) ?? "";
      } catch {
        detail = "";
      }
      const retryAfter = response.status === 429 ? 60 : null;
      // Fejlbeskeden indeholder aldrig nøglen eller headere.
      throw new FirecrawlApiError(
        `Firecrawl ${method} ${new URL(url).pathname} failed with ${response.status}${detail ? `: ${detail}` : ""}`,
        response.status,
        retryAfter,
      );
    }
    return response.json();
  }

  /** Starter en batch og venter, til den er færdig. Henter alle sider af resultatet (next). */
  async batchScrape(urls: string[]): Promise<FirecrawlBatchResult> {
    if (urls.length === 0) {
      return { batchId: "", status: "completed", creditsUsed: 0, documents: [], invalidUrls: [] };
    }
    const started = asRecord(
      await this.request("POST", `${this.baseUrl}/v1/batch/scrape`, buildBatchScrapeBody(urls)),
    );
    const batchId = asString(started.id);
    if (!batchId) {
      throw new FirecrawlApiError("Firecrawl batch scrape returned no id", 502);
    }
    const invalidUrls = Array.isArray(started.invalidURLs)
      ? started.invalidURLs.filter((u): u is string => typeof u === "string")
      : [];

    const deadline = this.now() + (this.options.batchTimeoutMs ?? 10 * 60 * 1000);
    let interval = this.options.pollIntervalMs ?? 2000;
    const maxInterval = this.options.maxPollIntervalMs ?? 15000;
    let status = "scraping";
    let creditsUsed: number | null = null;
    let first: Record<string, unknown> = {};
    for (;;) {
      first = asRecord(await this.request("GET", `${this.baseUrl}/v1/batch/scrape/${batchId}`));
      status = asString(first.status) ?? "unknown";
      creditsUsed = asNumber(first.creditsUsed);
      if (status === "completed" || status === "failed" || status === "cancelled") {
        break;
      }
      if (this.now() > deadline) {
        throw new FirecrawlApiError(`Firecrawl batch ${batchId} timed out`, 504);
      }
      await this.sleep(interval);
      interval = Math.min(interval * 2, maxInterval);
    }

    const rawDocs: unknown[] = Array.isArray(first.data) ? [...first.data] : [];
    let next = asString(first.next);
    while (next) {
      const page = asRecord(await this.request("GET", next));
      if (Array.isArray(page.data)) {
        rawDocs.push(...page.data);
      }
      next = asString(page.next);
    }
    return {
      batchId,
      status,
      creditsUsed,
      invalidUrls,
      documents: rawDocs.map((doc) => this.toDocument(doc)),
    };
  }

  private toDocument(raw: unknown): FirecrawlDocument {
    const doc = asRecord(raw);
    const meta = asRecord(doc.metadata);
    const sourceUrl = asString(meta.sourceURL) ?? asString(meta.url) ?? "";
    return {
      sourceUrl: normalizeUrl(sourceUrl),
      statusCode: asNumber(meta.statusCode),
      rawHtml: asString(doc.rawHtml) ?? asString(doc.html),
      markdown: asString(doc.markdown),
      title: asString(meta.title),
      scrapeId: asString(meta.scrapeId),
      error: asString(meta.error),
      creditsUsed: asNumber(meta.creditsUsed),
    };
  }
}

export { normalizeUrl as normalizeFirecrawlUrl };
