import { execFile } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { resolveConfig } from "vite";
import { afterEach, describe, expect, it } from "vitest";

const app = join(import.meta.dirname, "..");
const vite = join(app, "node_modules", ".bin", "vite");
const run = promisify(execFile);

let outDir: string;

/** `vite build` as CI and a deploy run it, with only the given VITE_API_BASE_URL. */
async function build(apiBase: string | undefined) {
  outDir = mkdtempSync(join(tmpdir(), "admin-build-"));
  const env = { ...process.env };
  delete env.VITE_API_BASE_URL;
  if (apiBase !== undefined) {
    env.VITE_API_BASE_URL = apiBase;
  }
  try {
    await run(vite, ["build", "--outDir", outDir, "--logLevel", "error"], { cwd: app, env });
    return { ok: true, output: "" };
  } catch (error) {
    // SAFETY: execFile rejects with the child's stderr on a non-zero exit.
    return { ok: false, output: String((error as { stderr?: string }).stderr) };
  }
}

function bundle(): string {
  const assets = join(outDir, "assets");
  return readdirSync(assets)
    .filter((file) => file.endsWith(".js"))
    .map((file) => readFileSync(join(assets, file), "utf8"))
    .join("\n");
}

afterEach(() => {
  rmSync(outDir, { recursive: true, force: true });
});

describe("The API address of an Admin build", () => {
  it.each([
    ["is missing", undefined],
    ["is empty", ""],
    ["is not an address", "api.kitcollective"],
    ["is not on the web", "ftp://api.example.com/v1"],
  ])(
    "fails the build and names the variable when it %s",
    async (_case, apiBase) => {
      const { ok, output } = await build(apiBase);

      expect(ok).toBe(false);
      expect(output).toContain("VITE_API_BASE_URL");
      expect(readdirSync(outDir)).toEqual([]);
    },
    60_000,
  );

  it("is built into Admin when it is set", async () => {
    const { ok, output } = await build("https://api.example.com/v1");

    expect(output).toBe("");
    expect(ok).toBe(true);
    expect(bundle()).toContain("https://api.example.com/v1");
    expect(bundle()).not.toContain("127.0.0.1:3000");
  }, 60_000);

  it("is not needed to run Admin locally", async () => {
    outDir = mkdtempSync(join(tmpdir(), "admin-dev-"));
    const before = process.env.VITE_API_BASE_URL;
    delete process.env.VITE_API_BASE_URL;
    try {
      const config = await resolveConfig({ root: app }, "serve", "development");
      expect(config.command).toBe("serve");
    } finally {
      if (before !== undefined) {
        process.env.VITE_API_BASE_URL = before;
      }
    }
  });
});
