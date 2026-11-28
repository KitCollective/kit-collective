/**
 * Which screens of the Expo app use a source file: a walk up the app's own import graph from the
 * file to the route files under `app/`. Type-only imports are skipped, they change nothing that
 * runs. The graph is read from source, so it never needs a hand-kept map of folders to screens.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";

const APP = "apps/mobile";
/**
 * Imports every tab's home so the swipe pager can render neighbours. It uses those screens without
 * showing them, so a screen's change stops here instead of counting as a change to the tab shell.
 */
export const PRELOAD_ONLY = `${APP}/src/navigation/place-home-warmup.ts`;
const SOURCE = /\.(ts|tsx|js|jsx)$/;
const TRIES = ["", ".ts", ".tsx", ".ios.ts", ".ios.tsx", ".js", "/index.ts", "/index.tsx"];
// `from "x"`, `import "x"`, `import("x")` and `require("x")`.
const IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["']([^"']+)["']/g;
const TYPE_ONLY = /\b(?:import|export)\s+type\s[^;]*?\sfrom\s*["'][^"']+["'];?/g;

const walk = (root, dir) =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? walk(root, `${dir}/${entry.name}`)
      : SOURCE.test(entry.name) && !/\.test\./.test(entry.name)
        ? [`${dir}/${entry.name}`]
        : [],
  );

function resolve(files, from, specifier) {
  let base;
  if (specifier.startsWith("@/")) {
    base = `${APP}/src/${specifier.slice(2)}`;
  } else if (specifier.startsWith(".")) {
    base = posix.join(posix.dirname(from), specifier).replace(/\.js$/, "");
  } else {
    return undefined;
  }
  return TRIES.map((ending) => `${base}${ending}`).find((path) => files.has(path));
}

/** @returns {Map<string, string[]>} file → the files that import it */
export function importers(root) {
  const files = new Set([...walk(root, `${APP}/app`), ...walk(root, `${APP}/src`)]);
  const graph = new Map([...files].map((file) => [file, []]));
  for (const file of files) {
    const source = readFileSync(join(root, file), "utf8").replace(TYPE_ONLY, "");
    for (const [, specifier] of source.matchAll(IMPORT)) {
      const target = resolve(files, file, specifier);
      if (target) {
        graph.get(target).push(file);
      }
    }
  }
  return graph;
}

/**
 * The route files that reach `file`, itself included. Undefined when the file is not part of the
 * graph or no route reaches it, which a caller must treat as "could be anywhere".
 * @param {Map<string, string[]>} graph
 */
export function routesUsing(graph, file) {
  if (!graph.has(file)) {
    return undefined;
  }
  const seen = new Set([file]);
  const queue = [file];
  for (const next of queue) {
    if (next === PRELOAD_ONLY && next !== file) {
      continue;
    }
    for (const parent of graph.get(next)) {
      if (!seen.has(parent)) {
        seen.add(parent);
        queue.push(parent);
      }
    }
  }
  const routes = queue.filter((path) => path.startsWith(`${APP}/app/`));
  return routes.length > 0 ? routes : undefined;
}
