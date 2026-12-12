/**
 * Sam's T3 client: five calls over a fixed allow-list of T3 MCP tools, every outcome a typed result.
 * A call never throws. It is refused when it is off the list, fails without a project id on a
 * launch, and turns a timeout, an unreachable machine or a failing tool into a result the card can
 * word ("the Mac does not answer"). Nothing the transport throws or the server says is copied into a
 * result or a log line, because it may carry an address or a token.
 */
import type { Logger } from "../log.js";
import { ALLOWED_TOOLS, type AllowedTool, isAllowedTool } from "./tools.js";
import {
  type Json,
  type McpToolResult,
  type McpTransport,
  T3UnreachableError,
} from "./transport.js";

export type T3Failure =
  /** The tool is not on the allow-list, or the arguments break its fixed shape. Nothing was sent. */
  | "refused"
  /** A launch without a KitCollective project id from config. Nothing was sent. */
  | "missing-project-id"
  /** The machine did not answer in time. */
  | "timeout"
  /** The machine could not be reached. */
  | "unreachable"
  /** The machine answered with an error, or with something the client cannot read. */
  | "failed"
  /** The client is in read mode: launch and send are refused in code. Nothing was sent. */
  | "read-only";

/** `read` lets only the tools that look pass; `full` also lets launch and send. */
export type T3Mode = "read" | "full";

export type T3Result =
  | { readonly ok: true; readonly value: Json }
  | { readonly ok: false; readonly failure: T3Failure };

export interface T3ClientOptions {
  readonly transport: McpTransport;
  /**
   * `read` refuses launch and send in code, whatever the token behind the transport allows.
   * There is no default: a caller names the mode, so a launch can never come from a forgotten one.
   */
  readonly mode: T3Mode;
  /** The KitCollective project id from Sam's config. Unset or blank makes every launch fail. */
  readonly projectId: string | undefined;
  readonly timeoutMs: number;
  readonly logger?: Logger;
}

export interface T3Client {
  listThreads(options?: {
    limit?: number;
    cursor?: number;
    statuses?: readonly ThreadStatus[];
  }): Promise<T3Result>;
  readThread(threadId: string): Promise<T3Result>;
  launchThread(thread: { title: string; message: string }): Promise<T3Result>;
  sendMessage(threadId: string, message: string): Promise<T3Result>;
  readPendingRequests(threadId?: string): Promise<T3Result>;
  /** For a tool name that arrives as data: anything off the allow-list is refused. */
  call(tool: string, args: Readonly<Record<string, Json>>): Promise<T3Result>;
}

/** The thread statuses T3 knows; a list filter may only name these. */
export const THREAD_STATUSES = [
  "idle",
  "preparing",
  "queued",
  "starting",
  "running",
  "waiting",
  "completed",
  "interrupted",
  "failed",
  "cancelled",
  "rolled_back",
] as const;
export type ThreadStatus = (typeof THREAD_STATUSES)[number];

const THREAD_STATUS_NAMES: ReadonlySet<string> = new Set(THREAD_STATUSES);

const refused: T3Result = { ok: false, failure: "refused" };
const readOnly: T3Result = { ok: false, failure: "read-only" };

/** The tools that change something. Read mode refuses them before anything is sent. */
const WRITING_TOOLS: ReadonlySet<AllowedTool> = new Set([
  ALLOWED_TOOLS.launchThread,
  ALLOWED_TOOLS.sendMessage,
]);

function nonEmpty(value: Json | undefined): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/** The keys each tool may carry. Any other key refuses the call before it is sent. */
const ALLOWED_KEYS: Record<AllowedTool, readonly string[]> = {
  [ALLOWED_TOOLS.listThreads]: ["projectId", "limit", "cursor", "statuses"],
  [ALLOWED_TOOLS.readThread]: ["threadId"],
  [ALLOWED_TOOLS.launchThread]: ["projectId", "title", "message"],
  [ALLOWED_TOOLS.sendMessage]: ["threadId", "message"],
  [ALLOWED_TOOLS.readPendingRequests]: ["action", "threadId"],
};

/** The fixed argument shape of each tool; false refuses the call before it is sent. */
function argsAllowed(tool: AllowedTool, args: Readonly<Record<string, Json>>): boolean {
  if (!Object.keys(args).every((key) => ALLOWED_KEYS[tool].includes(key))) return false;
  switch (tool) {
    case ALLOWED_TOOLS.listThreads:
      return (
        args.statuses === undefined ||
        (Array.isArray(args.statuses) &&
          args.statuses.every(
            (status) => typeof status === "string" && THREAD_STATUS_NAMES.has(status),
          ))
      );
    case ALLOWED_TOOLS.launchThread:
      return nonEmpty(args.projectId) && nonEmpty(args.title) && nonEmpty(args.message);
    case ALLOWED_TOOLS.readThread:
      return nonEmpty(args.threadId);
    case ALLOWED_TOOLS.sendMessage:
      return nonEmpty(args.threadId) && nonEmpty(args.message);
    case ALLOWED_TOOLS.readPendingRequests:
      // Answering a pending request would decide for a person: only listing and reading pass.
      return args.action === "list" || (args.action === "read" && nonEmpty(args.threadId));
  }
}

function readResult(result: McpToolResult): T3Result {
  if (result.isError === true) return { ok: false, failure: "failed" };
  if (result.structuredContent !== undefined) return { ok: true, value: result.structuredContent };
  const text = result.content?.find((part) => part.type === "text")?.text;
  if (text === undefined) return { ok: false, failure: "failed" };
  try {
    // SAFETY: JSON.parse only yields null, booleans, numbers, strings, arrays and plain objects: Json.
    return { ok: true, value: JSON.parse(text) as Json };
  } catch {
    return { ok: false, failure: "failed" };
  }
}

export function createT3Client(options: T3ClientOptions): T3Client {
  const { transport, timeoutMs, logger, mode } = options;
  const projectId = options.projectId?.trim() ? options.projectId.trim() : undefined;

  async function send(tool: AllowedTool, args: Readonly<Record<string, Json>>): Promise<T3Result> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<"timeout">((resolve) => {
      timer = setTimeout(() => {
        controller.abort();
        resolve("timeout");
      }, timeoutMs);
    });
    try {
      const outcome = await Promise.race([
        transport.callTool(tool, args, controller.signal).then(readResult),
        timedOut,
      ]);
      return outcome === "timeout" ? { ok: false, failure: "timeout" } : outcome;
    } catch (error) {
      if (error instanceof T3UnreachableError) return { ok: false, failure: "unreachable" };
      return { ok: false, failure: "failed" };
    } finally {
      clearTimeout(timer);
    }
  }

  async function run(tool: string, args: Readonly<Record<string, Json>>): Promise<T3Result> {
    const result = !isAllowedTool(tool)
      ? refused
      : mode === "read" && WRITING_TOOLS.has(tool)
        ? readOnly
        : argsAllowed(tool, args)
          ? await send(tool, args)
          : refused;
    // The log line names the tool and the outcome only, never the arguments or anything returned.
    logger?.info("t3 call", {
      tool: isAllowedTool(tool) ? tool : "(not allowed)",
      outcome: result.ok ? "ok" : result.failure,
    });
    return result;
  }

  return {
    listThreads: (listOptions) =>
      run(ALLOWED_TOOLS.listThreads, {
        ...(projectId === undefined ? {} : { projectId }),
        ...(listOptions?.limit === undefined ? {} : { limit: listOptions.limit }),
        ...(listOptions?.cursor === undefined ? {} : { cursor: listOptions.cursor }),
        ...(listOptions?.statuses === undefined ? {} : { statuses: [...listOptions.statuses] }),
      }),
    readThread: (threadId) => run(ALLOWED_TOOLS.readThread, { threadId }),
    launchThread: ({ title, message }) => {
      if (mode === "read") return run(ALLOWED_TOOLS.launchThread, {});
      if (projectId === undefined) {
        logger?.info("t3 call", {
          tool: ALLOWED_TOOLS.launchThread,
          outcome: "missing-project-id",
        });
        return Promise.resolve({ ok: false, failure: "missing-project-id" });
      }
      // The project id is always Sam's own: a caller cannot pass another one.
      return run(ALLOWED_TOOLS.launchThread, { projectId, title, message });
    },
    sendMessage: (threadId, message) => run(ALLOWED_TOOLS.sendMessage, { threadId, message }),
    readPendingRequests: (threadId) =>
      run(ALLOWED_TOOLS.readPendingRequests, {
        action: "list",
        ...(threadId === undefined ? {} : { threadId }),
      }),
    call: (tool, args) =>
      tool === ALLOWED_TOOLS.launchThread ? Promise.resolve(refused) : run(tool, args),
  };
}
