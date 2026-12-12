/**
 * The only T3 MCP tools Sam may call. The list is fixed here, in code: the client resolves a request
 * to one of these entries or refuses it, and nothing else can reach the transport.
 */

export const ALLOWED_TOOLS = {
  listThreads: "t3_thread_list",
  readThread: "t3_thread_read",
  launchThread: "t3_thread_launch",
  sendMessage: "t3_thread_send",
  readPendingRequests: "t3_pending_request",
} as const;

export type AllowedTool = (typeof ALLOWED_TOOLS)[keyof typeof ALLOWED_TOOLS];

const ALLOWED_NAMES: ReadonlySet<string> = new Set(Object.values(ALLOWED_TOOLS));

export function isAllowedTool(name: string): name is AllowedTool {
  return ALLOWED_NAMES.has(name);
}
