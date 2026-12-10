// Factory ratchet (KIT-17): deny Coolify REST service start/stop/restart.
// Season-range runs must use the Coolify MCP `control` tool (seed/coolify/mcp-call.sh),
// not POST /api/v1/services/{uuid}/start.
import { commandOf, ere, grep } from "./lib/hook-text.mjs";

// The MCP JSON-RPC path and helper scripts.
const MCP = ere(
  String.raw`seed/coolify/mcp-call\.sh|seed/coolify/start-apify-job\.sh|/mcp["[:space:]]`,
);
// Direct Coolify REST service lifecycle control (checker KIT-17 fail class 1).
const REST = ere(String.raw`/api/v1/services/[^[:space:]/]+/(start|stop|restart)`);
const CURL = ere(String.raw`curl[^;|&]*services/[^[:space:]/]+/(start|stop|restart)`);

/** @param {string} reading the hook payload @returns {string | null} the reason it denies */
export function judge(reading) {
  const command = commandOf(reading);
  if (command === "" || grep(command, MCP)) {
    return null;
  }
  if (grep(command, REST)) {
    return "BLOCKED: use Coolify MCP control (seed/coolify/start-apify-job.sh or mcp-call.sh), not Coolify REST /services/{uuid}/start.";
  }
  if (grep(command, CURL)) {
    return "BLOCKED: use Coolify MCP control (seed/coolify/start-apify-job.sh or mcp-call.sh), not curl to Coolify REST service start/stop/restart.";
  }
  return null;
}
