import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDb, resetDatabase } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

describe("POST /v1/waitlist with a consent text version", () => {
  let app: NestFastifyApplication;
  let handle: ReturnType<typeof createDb>;
  let nextIp = 0;

  // Each signup comes from its own address, so the per-IP cap never bites here.
  const signUp = (payload: unknown, headers: Record<string, string> = {}) => {
    nextIp += 1;
    return app.inject({
      method: "POST",
      url: "/v1/waitlist",
      payload: JSON.stringify(payload),
      headers: { "content-type": "application/json", ...headers },
      remoteAddress: `10.1.0.${nextIp}`,
    });
  };

  const rowsFor = async (email: string) =>
    (await handle.pool.query("SELECT * FROM waitlist_signup WHERE email = $1", [email])).rows;

  // The ledger cannot be emptied between tests, so each test uses its own address.
  const eventsFor = async (email: string) =>
    (
      await handle.pool.query(
        "SELECT * FROM marketing_consent_event WHERE email = $1 ORDER BY occurred_at",
        [email],
      )
    ).rows;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    await resetDatabase(DATABASE_URL, migrationsFolder);
    handle = createDb(DATABASE_URL);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
    await handle.pool.end();
  });

  it("stores the version on the row and appends one requested event", async () => {
    const response = await signUp({
      email: " New@Example.com ",
      source: "hero",
      textVersion: "newsletter-da-1",
    });

    expect(response.statusCode).toBe(204);
    expect(await rowsFor("new@example.com")).toMatchObject([
      { source: "hero", consent_text_version: "newsletter-da-1" },
    ]);
    const events = await eventsFor("new@example.com");
    expect(events).toMatchObject([
      {
        email: "new@example.com",
        user_id: null,
        purpose: "newsletter",
        channel: "email",
        event: "requested",
        surface: "web:hero",
        text_version: "newsletter-da-1",
      },
    ]);
    expect(events[0].request_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(events[0].occurred_at).toBeInstanceOf(Date);
  });

  it("stores a signup without a version as a launch-only one", async () => {
    const response = await signUp({ email: "oldpage@example.com", source: "closing" });

    expect(response.statusCode).toBe(204);
    expect(await rowsFor("oldpage@example.com")).toMatchObject([{ consent_text_version: null }]);
    expect(await eventsFor("oldpage@example.com")).toEqual([]);
  });

  it("rejects an unknown version and stores nothing", async () => {
    const response = await signUp({
      email: "unknown@example.com",
      source: "hero",
      textVersion: "newsletter-da-0",
    });

    expect(response.statusCode).toBe(400);
    expect(await rowsFor("unknown@example.com")).toEqual([]);
    expect(await eventsFor("unknown@example.com")).toEqual([]);
  });

  it("rejects a version from a source that is not a consent form", async () => {
    const response = await signUp({
      email: "elsewhere@example.com",
      source: "footer",
      textVersion: "newsletter-da-1",
    });

    expect(response.statusCode).toBe(400);
    expect(await rowsFor("elsewhere@example.com")).toEqual([]);
    expect(await eventsFor("elsewhere@example.com")).toEqual([]);
  });

  it("answers a known and an unknown address the same way", async () => {
    const payload = { email: "twice@example.com", source: "closing" };
    const first = await signUp({ ...payload, textVersion: "newsletter-da-1" });
    const second = await signUp({ ...payload, textVersion: "newsletter-da-1" });

    expect([first.statusCode, first.body]).toEqual([204, ""]);
    expect([second.statusCode, second.body]).toEqual([204, ""]);
    expect(await rowsFor("twice@example.com")).toHaveLength(1);
    const events = await eventsFor("twice@example.com");
    expect(events).toMatchObject([
      { event: "requested", surface: "web:closing" },
      { event: "requested", surface: "web:closing" },
    ]);
    expect(events[0].request_id).not.toBe(events[1].request_id);
  });

  it("keeps an old row's null version when it signs up again, and records the request", async () => {
    await signUp({ email: "early@example.com", source: "hero" });
    const again = await signUp({
      email: "early@example.com",
      source: "closing",
      textVersion: "newsletter-da-1",
    });

    expect(again.statusCode).toBe(204);
    expect(await rowsFor("early@example.com")).toMatchObject([
      { source: "hero", consent_text_version: null },
    ]);
    expect(await eventsFor("early@example.com")).toMatchObject([
      { event: "requested", surface: "web:closing", text_version: "newsletter-da-1" },
    ]);
  });

  it("stores neither the IP address nor the user agent", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/v1/waitlist",
      payload: JSON.stringify({
        email: "private@example.com",
        source: "hero",
        textVersion: "newsletter-da-1",
      }),
      headers: { "content-type": "application/json", "user-agent": "ProbeBrowser/9.1" },
      remoteAddress: "203.0.113.77",
    });

    expect(response.statusCode).toBe(204);
    const stored = JSON.stringify([
      await rowsFor("private@example.com"),
      await eventsFor("private@example.com"),
    ]);
    expect(stored).toContain("private@example.com");
    expect(stored).not.toContain("203.0.113.77");
    expect(stored).not.toContain("ProbeBrowser");
  });

  it.each([
    ["UPDATE", "UPDATE marketing_consent_event SET event = 'confirmed' WHERE email = $1"],
    ["DELETE", "DELETE FROM marketing_consent_event WHERE email = $1"],
    ["TRUNCATE", "TRUNCATE marketing_consent_event"],
  ])("refuses %s on the Consent ledger", async (operation, statement) => {
    const email = `locked-${operation.toLowerCase()}@example.com`;
    await signUp({ email, source: "hero", textVersion: "newsletter-da-1" });

    const parameters = statement.includes("$1") ? [email] : [];
    await expect(handle.pool.query(statement, parameters)).rejects.toThrow(
      `marketing_consent_event is insert only: ${operation} is refused`,
    );
    expect(await eventsFor(email)).toMatchObject([{ event: "requested" }]);
  });

  it("keeps the proof when the waitlist row is deleted", async () => {
    await signUp({ email: "gone@example.com", source: "hero", textVersion: "newsletter-da-1" });
    await handle.pool.query("DELETE FROM waitlist_signup WHERE email = $1", ["gone@example.com"]);

    expect(await eventsFor("gone@example.com")).toHaveLength(1);
  });
});
