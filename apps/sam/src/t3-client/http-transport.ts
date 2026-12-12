/**
 * The real McpTransport: MCP over Streamable HTTP with a bearer token. It opens one MCP session on
 * first use (initialize, then the initialized notification), keeps the session id, and sends each
 * tool call as a JSON-RPC `tools/call` POST. The answer may be plain JSON or a server-sent event
 * stream; both are read.
 *
 * Nothing it throws carries the address, the token or anything the server said: a failure is a
 * fixed-text error, because the client above never shows a message but a log line or a card could.
 * The token goes only in the Authorization header, and a redirect is an error, so the header is
 * never sent to an address the caller did not name.
 */
import {
  type Json,
  type McpToolResult,
  type McpTransport,
  T3UnreachableError,
} from "./transport.js";

export interface HttpTransportOptions {
  /** The hub's MCP endpoint. A secret: it is never logged or put in an error. */
  readonly url: string;
  /** The bearer token. A secret. */
  readonly token: string;
  /** Tests pass a fetch that does not reach the network. */
  readonly fetch?: typeof fetch;
}

const PROTOCOL_VERSION = "2025-06-18";
const CLIENT_INFO = { name: "sam", version: "0.0.0" } as const;

/** A JSON-RPC error answer, or an answer that is not MCP. The text is fixed on purpose. */
class McpProtocolError extends Error {
  constructor() {
    super("T3 MCP call failed");
    this.name = "McpProtocolError";
  }
}

/** The hub answered, but the session is gone: the transport opens a new one once. */
class SessionGone extends Error {}

interface JsonRpcAnswer {
  readonly result?: unknown;
  readonly error?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The JSON-RPC message with this id inside an SSE body, or undefined when there is none. */
function answerFromEvents(body: string, id: number): JsonRpcAnswer | undefined {
  for (const event of body.split(/\r?\n\r?\n/)) {
    const data = event
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).replace(/^ /, ""))
      .join("\n");
    if (data === "") continue;
    try {
      const message: unknown = JSON.parse(data);
      if (isRecord(message) && message.id === id) return message;
    } catch {
      // An event that is not JSON is not the answer; keep reading.
    }
  }
  return undefined;
}

/** An answer larger than this is not a tool result Sam wants. */
const MAX_ANSWER_BYTES = 4 * 1024 * 1024;

/**
 * The answer with this id from an event stream, read as it arrives: the stream may stay open after
 * the answer (Streamable HTTP allows it), so the read stops at the answer and drops the rest.
 */
async function readStreamAnswer(response: Response, id: number): Promise<JsonRpcAnswer> {
  const reader = response.body?.getReader();
  if (reader === undefined) throw new McpProtocolError();
  const decoder = new TextDecoder();
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (value !== undefined) text += decoder.decode(value, { stream: true });
      if (text.length > MAX_ANSWER_BYTES) throw new McpProtocolError();
      // Only complete events (up to the last blank line) can hold the answer yet; at the end, all.
      const lines = text.replaceAll("\r\n", "\n");
      const complete = done ? lines : lines.slice(0, lines.lastIndexOf("\n\n") + 2);
      const answer = answerFromEvents(complete, id);
      if (answer !== undefined) return answer;
      if (done) throw new McpProtocolError();
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

async function readAnswer(response: Response, id: number): Promise<JsonRpcAnswer> {
  if ((response.headers.get("content-type") ?? "").includes("text/event-stream")) {
    return readStreamAnswer(response, id);
  }
  const body = await response.text();
  try {
    const message: unknown = JSON.parse(body);
    if (isRecord(message) && message.id === id) return message;
  } catch {
    // fall through
  }
  throw new McpProtocolError();
}

function toToolResult(answer: JsonRpcAnswer): McpToolResult {
  if (answer.error !== undefined || !isRecord(answer.result)) throw new McpProtocolError();
  const { isError, content, structuredContent } = answer.result;
  return {
    ...(typeof isError === "boolean" ? { isError } : {}),
    ...(Array.isArray(content)
      ? {
          content: content.flatMap((part: unknown) =>
            isRecord(part) && typeof part.type === "string"
              ? [{ type: part.type, ...(typeof part.text === "string" ? { text: part.text } : {}) }]
              : [],
          ),
        }
      : {}),
    // SAFETY: structuredContent came out of JSON.parse, so it is Json.
    ...(structuredContent === undefined ? {} : { structuredContent: structuredContent as Json }),
  };
}

export function createHttpTransport(options: HttpTransportOptions): McpTransport {
  const { url, token } = options;
  const doFetch = options.fetch ?? fetch;
  let nextId = 0;
  let session: Promise<{ id: string | undefined }> | undefined;

  /**
   * One POST. A network failure is "unreachable" unless the caller aborted; a gateway error means
   * the machine behind the address is not answering, which is the same to a card.
   */
  async function post(
    body: Json,
    signal: AbortSignal,
    sessionId?: string,
    protocol = false,
  ): Promise<Response> {
    let response: Response;
    try {
      response = await doFetch(url, {
        method: "POST",
        redirect: "error",
        signal,
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          ...(sessionId === undefined ? {} : { "mcp-session-id": sessionId }),
          ...(protocol ? { "mcp-protocol-version": PROTOCOL_VERSION } : {}),
        },
        body: JSON.stringify(body),
      });
    } catch {
      if (signal.aborted) throw new Error("T3 MCP call aborted");
      throw new T3UnreachableError();
    }
    if (response.status === 502 || response.status === 503 || response.status === 504) {
      await response.body?.cancel();
      throw new T3UnreachableError();
    }
    if (sessionId !== undefined && response.status === 404) {
      await response.body?.cancel();
      throw new SessionGone();
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new McpProtocolError();
    }
    return response;
  }

  async function open(signal: AbortSignal): Promise<{ id: string | undefined }> {
    const id = ++nextId;
    const response = await post(
      {
        jsonrpc: "2.0",
        id,
        method: "initialize",
        params: { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: CLIENT_INFO },
      },
      signal,
    );
    const answer = await readAnswer(response, id);
    if (answer.error !== undefined || !isRecord(answer.result)) throw new McpProtocolError();
    const sessionId = response.headers.get("mcp-session-id") ?? undefined;
    const notified = await post(
      { jsonrpc: "2.0", method: "notifications/initialized" },
      signal,
      sessionId,
      true,
    );
    await notified.body?.cancel();
    return { id: sessionId };
  }

  /** One session at a time; a session that failed to open is not kept. */
  function ensureSession(signal: AbortSignal): Promise<{ id: string | undefined }> {
    session ??= open(signal).catch((error: unknown) => {
      session = undefined;
      throw error;
    });
    return session;
  }

  async function call(
    name: string,
    args: Readonly<Record<string, Json>>,
    signal: AbortSignal,
  ): Promise<McpToolResult> {
    const { id: sessionId } = await ensureSession(signal);
    const id = ++nextId;
    const response = await post(
      { jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } },
      signal,
      sessionId,
      true,
    );
    return toToolResult(await readAnswer(response, id));
  }

  return {
    callTool: async (name, args, signal) => {
      try {
        return await call(name, args, signal);
      } catch (error) {
        if (!(error instanceof SessionGone)) throw error;
        // The hub forgot the session (it restarted): open a new one, once.
        session = undefined;
        try {
          return await call(name, args, signal);
        } catch (again) {
          if (again instanceof SessionGone) throw new McpProtocolError();
          throw again;
        }
      }
    },
  };
}
