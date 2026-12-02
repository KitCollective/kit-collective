import "reflect-metadata";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { describe, expect, it } from "vitest";
import { apiServerOptions } from "../src/config/server-options.js";
import { VISION_JSON_BODY_LIMIT_BYTES } from "../src/vision/vision-http-limits.js";

describe("vision HTTP body limit", () => {
  it("raises Fastify JSON bodyLimit above 1MiB for identity photo POSTs", async () => {
    const moduleRef = await Test.createTestingModule({}).compile();
    const app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(apiServerOptions),
    );
    const server = app.getHttpAdapter().getInstance();
    server.post("/echo", async () => "received");
    await app.init();
    await server.ready();
    const post = (bytes: number) =>
      app.inject({ method: "POST", url: "/echo", payload: { photo: "x".repeat(bytes) } });
    try {
      expect((await post(2 * 1024 * 1024)).statusCode).toBe(200);
      expect((await post(VISION_JSON_BODY_LIMIT_BYTES)).statusCode).toBe(413);
    } finally {
      await app.close();
    }
  });

  it("is what the API starts with", () => {
    const main = readFileSync(join(__dirname, "../src/main.ts"), "utf8");
    expect(main).toContain("new FastifyAdapter(apiServerOptions)");
  });
});
