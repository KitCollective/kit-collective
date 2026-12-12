import { BAKE_OFF_CANDIDATES, formatBakeOffReport, runBakeOff } from "./embedding-bake-off.js";
import { createOpenRouterEmbedder } from "./openrouter-embedder.js";

/**
 * `node dist/catalog/run-embedding-bake-off.js` from apps/api. Embeds the bake-off fixture with
 * every candidate through the Google-pinned OpenRouter route and prints the table for the ticket
 * Log. Needs OPENROUTER_VISION_API_KEY; it never prints the key.
 */
async function main(): Promise<number> {
  const apiKey = process.env.OPENROUTER_VISION_API_KEY?.trim();
  if (!apiKey) {
    console.error("OPENROUTER_VISION_API_KEY is not set: the bake-off needs the Nest Vision key.");
    return 2;
  }
  const rows = [];
  for (const candidate of BAKE_OFF_CANDIDATES) {
    try {
      const result = await runBakeOff(createOpenRouterEmbedder({ apiKey, model: candidate.model }));
      rows.push({ result, candidate });
    } catch (error) {
      console.error(
        `${candidate.model}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  process.stdout.write(`${formatBakeOffReport(rows)}\n`);
  return rows.length === BAKE_OFF_CANDIDATES.length ? 0 : 1;
}

process.exitCode = await main();
