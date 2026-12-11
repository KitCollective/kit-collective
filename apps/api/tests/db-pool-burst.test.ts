import { readFileSync } from "node:fs";
import { connect, createServer, type Server, type Socket } from "node:net";
import { Test } from "@nestjs/testing";
import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { DB, DbModule, type DbToken } from "../src/db/db.module.js";

// The nightly Device flows ran the local API on a loaded macOS runner, where opening a Postgres
// connection took longer than the Nest pool's 2 s connect timeout. A burst of parallel queries
// (listJerseys' Promise.all of 10) then failed with "timeout exceeded when trying to connect"
// and the app got HTTP 500. A proxy that delays every new connection reproduces that runner.
const SLOW_CONNECT_MILLIS = 2500;
const BURST = 10;

const LOCAL_API_SCRIPT = new URL("../../mobile/.maestro/local-api.sh", import.meta.url);

function localApiEnv(name: string): string {
  const script = readFileSync(LOCAL_API_SCRIPT, "utf8");
  const match = script.match(new RegExp(`^export ${name}="?([^"\\n]+)"?$`, "m"));
  if (!match?.[1]) {
    throw new Error(`local-api.sh does not export ${name}`);
  }
  return match[1];
}

// A URL with `?host=/dir` reaches a Unix socket (a socket-only Postgres); the proxy then
// forwards to that socket, not to TCP.
function upstreamOf(target: URL): { path: string } | { port: number; host: string } {
  const socketDir = target.searchParams.get("host");
  if (socketDir?.startsWith("/")) {
    return { path: `${socketDir}/.s.PGSQL.${target.port || 5432}` };
  }
  return { port: Number(target.port || 5432), host: target.hostname };
}

function slowConnectProxy(target: URL): Promise<{ server: Server; port: number }> {
  const sockets = new Set<Socket>();
  const server = createServer((client) => {
    sockets.add(client);
    client.pause();
    const timer = setTimeout(() => {
      const upstream = connect(upstreamOf(target));
      sockets.add(upstream);
      upstream.on("error", () => client.destroy());
      client.on("error", () => upstream.destroy());
      client.on("close", () => upstream.destroy());
      upstream.on("close", () => client.destroy());
      client.pipe(upstream).pipe(client);
      client.resume();
    }, SLOW_CONNECT_MILLIS);
    client.on("close", () => clearTimeout(timer));
  });
  server.on("close", () => {
    for (const socket of sockets) socket.destroy();
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address === null || typeof address === "string") throw new Error("no proxy port");
      resolve({ server, port: address.port });
    });
  });
}

async function dbThroughModule(): Promise<DbToken> {
  const moduleRef = await Test.createTestingModule({ imports: [DbModule] }).compile();
  return moduleRef.get<DbToken>(DB);
}

describe("Nest DB pool under a burst on a slow-connecting Postgres", () => {
  const databaseUrl = process.env.API_TEST_DATABASE_URL ?? "";
  if (!databaseUrl) throw new Error("API_TEST_DATABASE_URL is set by tests/setup.ts");
  const saved = {
    url: process.env.DATABASE_URL,
    timeout: process.env.DATABASE_CONNECTION_TIMEOUT_MILLIS,
  };
  let proxy: { server: Server; port: number };
  let proxiedUrl: string;
  const dbs: DbToken[] = [];

  beforeAll(async () => {
    proxy = await slowConnectProxy(new URL(databaseUrl));
    const url = new URL(databaseUrl);
    url.hostname = "127.0.0.1";
    url.port = String(proxy.port);
    url.searchParams.delete("host");
    proxiedUrl = url.toString();
  });

  afterEach(async () => {
    await Promise.all(dbs.splice(0).map((db) => db.$client.end()));
    for (const [key, value] of [
      ["DATABASE_URL", saved.url],
      ["DATABASE_CONNECTION_TIMEOUT_MILLIS", saved.timeout],
    ] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  afterAll(async () => {
    await new Promise((resolve) => proxy.server.close(resolve));
  });

  function burst(db: DbToken) {
    return Promise.all(Array.from({ length: BURST }, () => db.execute(sql`select 1 as one`)));
  }

  it("answers every query of the burst with the local API's connect timeout", async () => {
    process.env.DATABASE_URL = proxiedUrl;
    process.env.DATABASE_CONNECTION_TIMEOUT_MILLIS = localApiEnv(
      "DATABASE_CONNECTION_TIMEOUT_MILLIS",
    );
    const db = await dbThroughModule();
    dbs.push(db);

    const results = await burst(db);

    expect(results).toHaveLength(BURST);
    expect(results.every((result) => result.rows[0]?.one === 1)).toBe(true);
  });

  it("keeps failing fast without the variable, as production does", async () => {
    process.env.DATABASE_URL = proxiedUrl;
    delete process.env.DATABASE_CONNECTION_TIMEOUT_MILLIS;
    const db = await dbThroughModule();
    dbs.push(db);

    await expect(burst(db)).rejects.toThrow(/timeout/i);
  });

  it("refuses a connect timeout that is not a positive whole number", async () => {
    process.env.DATABASE_URL = databaseUrl;
    process.env.DATABASE_CONNECTION_TIMEOUT_MILLIS = "soon";

    await expect(dbThroughModule()).rejects.toThrow(/DATABASE_CONNECTION_TIMEOUT_MILLIS/);
  });
});
