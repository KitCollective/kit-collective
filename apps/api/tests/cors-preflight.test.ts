import "reflect-metadata";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { corsOptions } from "../src/config/cors-origins.js";

const ADMIN_ORIGIN = "https://admin.example.com";

describe("CORS preflight", () => {
  const originalOrigins = process.env.CORS_ALLOWED_ORIGINS;
  let app: NestFastifyApplication;

  function preflight(origin: string, method: string) {
    return app.inject({
      method: "OPTIONS",
      url: "/v1/admin/billing/offer",
      headers: {
        origin,
        "access-control-request-method": method,
        "access-control-request-headers": "authorization,content-type",
      },
    });
  }

  beforeAll(async () => {
    process.env.CORS_ALLOWED_ORIGINS = ADMIN_ORIGIN;
    const moduleRef = await Test.createTestingModule({}).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.enableCors(corsOptions);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
    if (originalOrigins === undefined) {
      delete process.env.CORS_ALLOWED_ORIGINS;
    } else {
      process.env.CORS_ALLOWED_ORIGINS = originalOrigins;
    }
  });

  it.each(["GET", "POST", "PUT", "PATCH", "DELETE"])(
    "lets an allowed origin send %s",
    async (method) => {
      const response = await preflight(ADMIN_ORIGIN, method);

      expect(response.statusCode).toBe(204);
      expect(response.headers["access-control-allow-origin"]).toBe(ADMIN_ORIGIN);
      expect(String(response.headers["access-control-allow-methods"]).split(/,\s*/)).toContain(
        method,
      );
    },
  );

  it.each(["GET", "PATCH", "DELETE"])(
    "gives an origin off the list nothing for %s",
    async (method) => {
      const response = await preflight("https://evil.example.com", method);

      expect(response.headers["access-control-allow-origin"]).toBeUndefined();
      expect(response.headers["access-control-allow-methods"]).toBeUndefined();
    },
  );
});
