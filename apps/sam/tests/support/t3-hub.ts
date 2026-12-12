import {
  type Json,
  type McpToolResult,
  type McpTransport,
  T3UnreachableError,
} from "../../src/t3-client/transport.js";

export interface HubThread {
  threadId: string;
  title: string;
  status: string;
  updatedAt: string;
  pullRequests?: { repository: string; number: number; state: string }[];
  /** Ids of the open questions the thread has. */
  questions?: string[];
}

export interface FakeHub extends McpTransport {
  /** The tool names that reached the server, in order. */
  readonly toolNames: string[];
  readonly calls: { name: string; args: Readonly<Record<string, Json>> }[];
  setThreads(threads: readonly HubThread[]): void;
  /** The next calls cannot reach the machine, until up() is called. */
  goDown(): void;
  /** The next calls answer with a failing tool result, until up() is called. */
  failTools(): void;
  up(): void;
}

const asText = (value: Json): McpToolResult => ({
  content: [{ type: "text", text: JSON.stringify(value) }],
});

/** An in-memory T3 hub that answers the list, read and pending tools in the shapes the real one uses. */
export function fakeHub(initial: readonly HubThread[] = []): FakeHub {
  let threads = [...initial];
  let mode: "up" | "down" | "tool-error" = "up";
  const toolNames: string[] = [];
  const calls: { name: string; args: Readonly<Record<string, Json>> }[] = [];

  return {
    toolNames,
    calls,
    setThreads: (next) => {
      threads = [...next];
    },
    goDown: () => {
      mode = "down";
    },
    failTools: () => {
      mode = "tool-error";
    },
    up: () => {
      mode = "up";
    },
    callTool: async (name, args) => {
      if (mode === "down")
        throw new T3UnreachableError("connect failed: https://hub.example.test/mcp");
      toolNames.push(name);
      calls.push({ name, args });
      if (mode === "tool-error")
        return { isError: true, content: [{ type: "text", text: "boom" }] };
      switch (name) {
        case "t3_thread_list": {
          const statuses = Array.isArray(args.statuses) ? args.statuses : undefined;
          const rows = threads
            .filter((thread) => statuses === undefined || statuses.includes(thread.status))
            .slice(0, typeof args.limit === "number" ? args.limit : 50)
            .map(({ questions: _questions, ...row }) => ({
              projectId: "project-kc",
              createdBy: "agent",
              ...row,
            }));
          return asText({ projectId: "project-kc", threads: rows, total: rows.length });
        }
        case "t3_pending_request": {
          const thread = threads.find((candidate) => candidate.threadId === args.threadId);
          return asText({ requestIds: thread?.questions ?? [] });
        }
        case "t3_thread_read":
          return asText({ messages: [{ text: "private words from a message" }] });
        default:
          return { isError: true, content: [{ type: "text", text: `unknown tool ${name}` }] };
      }
    },
  };
}
