import "reflect-metadata";
import { describe, expect, it } from "vitest";
import { visionWorkerConcurrency } from "../src/vision/vision-queue.service.js";

describe("vision worker concurrency", () => {
  it("runs four Vision jobs at once unless VISION_WORKER_CONCURRENCY says otherwise", () => {
    expect(visionWorkerConcurrency({})).toBe(4);
    expect(visionWorkerConcurrency({ VISION_WORKER_CONCURRENCY: "6" })).toBe(6);
  });

  it.each(["0", "-2", "two", "1.5", ""])("keeps four when the setting is %j", (value) => {
    expect(visionWorkerConcurrency({ VISION_WORKER_CONCURRENCY: value })).toBe(4);
  });
});
