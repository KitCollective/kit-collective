/**
 * The seam between Sam's T3 client and whatever carries MCP calls to the T3 hub. The client talks to
 * this interface only; the real connection (URL, login, token) is a later ticket and lives behind it,
 * so nothing in this module knows or stores an address or a credential.
 */

export type Json =
  | null
  | boolean
  | number
  | string
  | readonly Json[]
  | { readonly [key: string]: Json };

/** The part of an MCP `tools/call` result the client reads. */
export interface McpToolResult {
  readonly isError?: boolean;
  readonly content?: readonly { readonly type: string; readonly text?: string }[];
  readonly structuredContent?: Json;
}

export interface McpTransport {
  /**
   * Calls one tool by name. It rejects with T3UnreachableError when the machine cannot be reached
   * and honours `signal` by rejecting when it aborts. Any other rejection is treated as a failure
   * whose message is never shown, because it may carry an address.
   */
  callTool(
    name: string,
    args: Readonly<Record<string, Json>>,
    signal: AbortSignal,
  ): Promise<McpToolResult>;
}

/** What a transport throws when the machine cannot be reached at all. */
export class T3UnreachableError extends Error {
  constructor(message = "T3 machine unreachable") {
    super(message);
    this.name = "T3UnreachableError";
  }
}
