#!/usr/bin/env node
// Runs one ratchet hook module as a command, for the `.sh` file of the same name and its tests.
// The ratchet runner does not use this: it loads the modules in its own process.
// Usage: node lib/run-hook.mjs <hook>, for .claude/hooks/<hook>.mjs.
// Stdin: hook JSON. Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny. A crash or an answer
// that is neither null nor a reason prints no verdict, which the runner denies.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const reading = readFileSync(0, "utf8");
const { judge } = await import(pathToFileURL(join(here, "..", `${process.argv[2]}.mjs`)).href);
const reason = await judge(reading, { root: process.cwd(), env: process.env });
if (reason === null) {
  process.stdout.write('{"permission":"allow"}\n');
  process.exit(0);
}
if (typeof reason === "string" && reason !== "") {
  const body = { permission: "deny", user_message: reason, agent_message: reason };
  process.stdout.write(`${JSON.stringify(body)}\n`);
  process.exit(2);
}
process.exit(1);
