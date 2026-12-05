import "./offline-github.mjs";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

/** Workspace package name → directory and manifest. */
const manifests = new Map(
  ["apps", "packages", "seed"].flatMap((group) =>
    readdirSync(join(ROOT, group))
      .map((name) => `${group}/${name}`)
      .filter((dir) => existsSync(join(ROOT, dir, "package.json")))
      .map((dir) => {
        const json = JSON.parse(readFileSync(join(ROOT, dir, "package.json"), "utf8"));
        return [json.name, { dir, json }];
      }),
  ),
);

/** The workspace packages a target needs, itself included, following the given manifest fields. */
function closure(target, fields) {
  const seen = new Set([target]);
  for (const name of seen) {
    const { json } = manifests.get(name);
    for (const field of fields) {
      for (const [dependency, version] of Object.entries(json[field] ?? {})) {
        if (String(version).startsWith("workspace:")) seen.add(dependency);
      }
    }
  }
  return [...seen].map((name) => manifests.get(name).dir);
}

function stages(dockerfile) {
  const text = readFileSync(join(ROOT, dockerfile), "utf8").replaceAll("\r\n", "\n");
  const split = text.search(/^FROM \S+ AS runtime$/m);
  assert.ok(split > 0, `${dockerfile} has a runtime stage`);
  return { build: text.slice(0, split), runtime: text.slice(split) };
}

const IMAGES = [
  ["Dockerfile", "@kit/api"],
  ["packages/ingest/coolify/Dockerfile", "@kit/ingest"],
];

const rootManifest = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
const patches = Object.values(rootManifest.pnpm?.patchedDependencies ?? {});

for (const [dockerfile] of IMAGES) {
  test(`${dockerfile} copies the patch files before every install`, () => {
    for (const [name, stage] of Object.entries(stages(dockerfile))) {
      const lines = stage.split("\n");
      const install = lines.findIndex((line) => line.startsWith("RUN pnpm install"));
      if (patches.length === 0 || install < 0) continue;
      assert.ok(
        lines.slice(0, install).includes("COPY patches patches"),
        `${name}: pnpm install needs COPY patches patches before it`,
      );
    }
  });
}

for (const [dockerfile, target] of IMAGES) {
  test(`${dockerfile} copies every workspace package ${target} needs`, () => {
    const { build, runtime } = stages(dockerfile);
    const has = (stage, line) => stage.split("\n").includes(line);
    const missing = [];
    for (const dir of closure(target, ["dependencies", "devDependencies"])) {
      for (const line of [`COPY ${dir}/package.json ${dir}/`, `COPY ${dir} ${dir}`]) {
        if (!has(build, line)) missing.push(`build: ${line}`);
      }
    }
    for (const dir of closure(target, ["dependencies"])) {
      for (const line of [
        `COPY ${dir}/package.json ${dir}/`,
        `COPY --from=build /app/${dir}/dist ${dir}/dist`,
      ]) {
        if (!has(runtime, line)) missing.push(`runtime: ${line}`);
      }
    }
    assert.deepEqual(missing, []);
  });
}
