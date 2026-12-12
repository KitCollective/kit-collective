import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { Json } from "../../src/t3-client/transport.js";

export interface HttpMcpServer {
  /** The endpoint, on loopback. Fake: no real hub is ever behind it. */
  readonly url: string;
  /** Every JSON-RPC method the server received, in order. */
  readonly methods: readonly string[];
  /** The tools/call names and arguments the server received, in order. */
  readonly toolCalls: readonly { name: string; args: Json }[];
  /** The Authorization headers seen, in order. */
  readonly authorizations: readonly (string | undefined)[];
  /** Answer tools/call as an event stream instead of plain JSON. */
  streamAnswers(on: boolean, options?: { keepOpen?: boolean }): void;
  /** Forget every session, as a restarted hub does. */
  forgetSessions(): void;
  /** Answer 503 to everything, as a proxy in front of a stopped hub does. */
  stopBehind(on: boolean): void;
  /** Redirect every request to another address. */
  redirectTo(location: string | undefined): void;
  close(): Promise<void>;
}

export const FAKE_TOKEN = "t3-test-FAKE0bearer0token0z9y8x7";

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const parts: Buffer[] = [];
    request.on("data", (part: Buffer) => parts.push(part));
    request.on("end", () => resolve(Buffer.concat(parts).toString("utf8")));
    request.on("error", reject);
  });
}

/** A loopback server that speaks the part of Streamable HTTP MCP the transport uses. */
export async function startHttpMcpServer(options: {
  token?: string;
  tools: (name: string, args: Json) => Json;
}): Promise<HttpMcpServer> {
  const token = options.token ?? FAKE_TOKEN;
  const methods: string[] = [];
  const toolCalls: { name: string; args: Json }[] = [];
  const authorizations: (string | undefined)[] = [];
  const sessions = new Set<string>();
  let sessionCounter = 0;
  let streaming = false;
  let keepOpen = false;
  let stopped = false;
  let redirect: string | undefined;

  function send(response: ServerResponse, status: number, body: Json | undefined, headers = {}) {
    response.writeHead(status, { "content-type": "application/json", ...headers });
    response.end(body === undefined ? "" : JSON.stringify(body));
  }

  const server: Server = createServer((request, response) => {
    void (async () => {
      authorizations.push(request.headers.authorization);
      if (redirect !== undefined) {
        response.writeHead(307, { location: redirect });
        response.end();
        return;
      }
      if (stopped) return send(response, 503, undefined);
      if (request.headers.authorization !== `Bearer ${token}`)
        return send(response, 401, undefined);
      // SAFETY: the transport under test sends JSON-RPC bodies of exactly this shape.
      const message = JSON.parse(await readBody(request)) as {
        id?: number;
        method: string;
        params?: { name?: string; arguments?: Json };
      };
      methods.push(message.method);
      if (message.method === "initialize") {
        const id = `session-${++sessionCounter}`;
        sessions.add(id);
        return send(
          response,
          200,
          {
            jsonrpc: "2.0",
            id: message.id ?? null,
            result: { protocolVersion: "2025-06-18", capabilities: { tools: {} } },
          },
          { "mcp-session-id": id },
        );
      }
      const session = request.headers["mcp-session-id"];
      if (typeof session !== "string" || !sessions.has(session))
        return send(response, 404, undefined);
      if (message.method === "notifications/initialized") return send(response, 202, undefined);
      if (message.method === "tools/call") {
        const name = message.params?.name ?? "";
        const args = message.params?.arguments ?? {};
        toolCalls.push({ name, args });
        const result = {
          jsonrpc: "2.0",
          id: message.id ?? null,
          result: { content: [{ type: "text", text: JSON.stringify(options.tools(name, args)) }] },
        };
        if (streaming) {
          response.writeHead(200, { "content-type": "text/event-stream" });
          const events = `event: ping\ndata: {"jsonrpc":"2.0","method":"notifications/progress"}\n\nevent: message\ndata: ${JSON.stringify(result)}\n\n`;
          // A stream the hub leaves open after the answer: the transport must not wait for its end.
          if (keepOpen) response.write(events);
          else response.end(events);
          return;
        }
        return send(response, 200, result);
      }
      return send(response, 400, undefined);
    })();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  // SAFETY: after listen on a port, address() is an AddressInfo, not a pipe name or null.
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}/mcp`,
    methods,
    toolCalls,
    authorizations,
    streamAnswers: (on, streamOptions) => {
      streaming = on;
      keepOpen = streamOptions?.keepOpen === true;
    },
    forgetSessions: () => sessions.clear(),
    stopBehind: (on) => {
      stopped = on;
    },
    redirectTo: (location) => {
      redirect = location;
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
