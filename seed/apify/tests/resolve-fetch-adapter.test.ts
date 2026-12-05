import { afterEach, describe, expect, it } from "vitest";
import { resolveFetchAdapter } from "../src/resolve-fetch-adapter.js";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

function liveEnv(): void {
  delete process.env.SEED_APIFY_FIXTURE;
  delete process.env.SEED_KADER_HTML;
  delete process.env.SEED_PROXY_URL;
  delete process.env.SEED_REQUIRE_PROXY;
  delete process.env.SEED_TM_TRANSPORT;
}

describe("resolveFetchAdapter", () => {
  it("refuses kader fetch when no env names a transport", async () => {
    liveEnv();

    await expect(resolveFetchAdapter()).rejects.toThrow(
      /Refusing to fetch from this machine's IP by default/,
    );
  });

  it("selects kader fetch once the transport is named", async () => {
    liveEnv();
    process.env.SEED_TM_TRANSPORT = "direct";

    const resolved = await resolveFetchAdapter();
    expect(resolved.adapter.fetchClubSeason).toBeTypeOf("function");
    expect(resolved.transport).toBe("direct");
    await resolved.close?.();
  });

  it("uses nested fixture adapter when SEED_APIFY_FIXTURE is set", async () => {
    process.env.SEED_APIFY_FIXTURE = "/tmp/superliga-mini.json";
    const resolved = await resolveFetchAdapter();
    expect(resolved.adapter.fetchClubSeason).toBeTypeOf("function");
  });

  it("uses kader HTML fixtures when SEED_KADER_HTML is set", async () => {
    process.env.SEED_KADER_HTML = "/tmp/kader-html";
    const resolved = await resolveFetchAdapter();
    expect(resolved.adapter.fetchClubSeason).toBeTypeOf("function");
  });

  describe("with the settings of the removed paid fetch still in the environment", () => {
    function oldSettingsEnv(): void {
      liveEnv();
      process.env.SEED_FETCH = "apify";
      process.env.SEED_APIFY_RECORDINGS = "/tmp/actor-recordings";
      process.env.SEED_APIFY_ACTOR_ID = "someone/some-actor";
      process.env.APIFY_TOKEN = "test-token";
    }

    it("uses the default fetch", async () => {
      oldSettingsEnv();
      process.env.SEED_TM_TRANSPORT = "direct";

      const resolved = await resolveFetchAdapter();
      expect(resolved.transport).toBe("direct");
      expect(resolved.jerseyNumbers).toBe(resolved.adapter);
      expect(resolved.catalogMarks).toBe(resolved.adapter);
      await resolved.close?.();
    });

    it("refuses an unnamed transport like any default run, without naming Apify", async () => {
      oldSettingsEnv();

      const refusal = await resolveFetchAdapter().then(
        () => "resolved",
        (error: unknown) => String(error),
      );
      expect(refusal).toMatch(/Refusing to fetch from this machine's IP by default/);
      expect(refusal).not.toMatch(/apify/i);
    });
  });
});
