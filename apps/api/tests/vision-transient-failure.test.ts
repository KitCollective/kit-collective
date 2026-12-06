import type { Db } from "@kit/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GeminiVisionAdapter } from "../dist/vision/gemini-vision.adapter.js";
import { VisionTransientError } from "../dist/vision/vision-read-retry.js";

const PHOTOS = [{ role: "front", bytes: new Uint8Array(64).fill(1) }];

/** Which failures of the first look the adapter hands on to be tried again. */
describe("a Vision read that the provider refused", () => {
  const originalEnv = { ...process.env };
  // SAFETY: every case here fails at the first look, before the catalog would be read.
  const adapter = new GeminiVisionAdapter({} as Db);

  beforeEach(() => {
    process.env.OPENROUTER_VISION_API_KEY = "test-key";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  it.each([402, 408, 429, 500, 503])("may pass when OpenRouter answers HTTP %i", async (status) => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status }));
    await expect(adapter.infer(PHOTOS)).rejects.toBeInstanceOf(VisionTransientError);
  });

  it("may pass when the call never reached the provider", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });
    await expect(adapter.infer(PHOTOS)).rejects.toBeInstanceOf(VisionTransientError);
  });

  it.each([400, 401, 403, 413])("reads nothing when OpenRouter answers HTTP %i", async (status) => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status }));
    await expect(adapter.infer(PHOTOS)).resolves.toBeNull();
  });

  it("reads nothing when the model's answer cannot be read", async () => {
    vi.stubGlobal(
      "fetch",
      async () => new Response(JSON.stringify({ choices: [{ message: { content: "no json" } }] })),
    );
    await expect(adapter.infer(PHOTOS)).resolves.toBeNull();
  });
});
