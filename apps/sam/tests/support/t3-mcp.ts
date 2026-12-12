import {
  type Json,
  type McpToolResult,
  type McpTransport,
  T3UnreachableError,
} from "../../src/t3-client/transport.js";

export interface McpCall {
  readonly name: string;
  readonly args: Readonly<Record<string, Json>>;
}

export interface FakeT3Mcp extends McpTransport {
  /** Every call that reached the server, in order. A refused call never shows up here. */
  readonly calls: readonly McpCall[];
  /** The next calls never answer, until the signal aborts. */
  hang(): void;
  /** The next calls cannot reach the machine. */
  goDown(): void;
  /** The next calls answer with a failing tool result. */
  failTools(): void;
  /** The next calls throw this error, as a transport with a broken connection would. */
  breakWith(error: Error): void;
}

const asText = (value: Json): McpToolResult => ({
  content: [{ type: "text", text: JSON.stringify(value) }],
});

const toolError = (message: string): McpToolResult => ({
  isError: true,
  content: [{ type: "text", text: message }],
});

/** An in-memory MCP server with the five T3 tools Sam may use, and failure modes a test can switch on. */
export function fakeT3Mcp(): FakeT3Mcp {
  const calls: McpCall[] = [];
  const threads: { id: string; title: string; projectId: string }[] = [
    { id: "thread-1", title: "Issue #019", projectId: "project-kc" },
  ];
  let mode: "up" | "hang" | "down" | "tool-error" | "broken" = "up";
  let broken: Error | undefined;

  function serve(name: string, args: Readonly<Record<string, Json>>): McpToolResult {
    switch (name) {
      case "t3_thread_list":
        return asText(threads);
      case "t3_thread_read": {
        const thread = threads.find((candidate) => candidate.id === args.threadId);
        return thread ? asText(thread) : toolError("no thread");
      }
      case "t3_thread_launch": {
        const thread = {
          id: `thread-${threads.length + 1}`,
          title: String(args.title),
          projectId: String(args.projectId),
        };
        threads.push(thread);
        return { structuredContent: thread };
      }
      case "t3_thread_send":
        return asText({ delivered: true });
      case "t3_pending_request":
        return asText([]);
      default:
        return toolError(`unknown tool ${name}`);
    }
  }

  return {
    calls,
    hang: () => {
      mode = "hang";
    },
    goDown: () => {
      mode = "down";
    },
    failTools: () => {
      mode = "tool-error";
    },
    breakWith: (error) => {
      mode = "broken";
      broken = error;
    },
    callTool: (name, args, signal) =>
      new Promise((resolve, reject) => {
        if (mode === "down") {
          reject(new T3UnreachableError("connect failed: https://t3.example.test/mcp"));
          return;
        }
        if (mode === "broken") {
          reject(broken);
          return;
        }
        calls.push({ name, args });
        if (mode === "hang") {
          signal.addEventListener("abort", () => reject(new Error("aborted")));
          return;
        }
        resolve(mode === "tool-error" ? toolError("boom token=secret-token") : serve(name, args));
      }),
  };
}
