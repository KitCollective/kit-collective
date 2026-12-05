#!/usr/bin/env node
/**
 * Static import boundary check for CI.
 * - Client apps must not import @kit/db, packages/db, or apps/api
 * - apps/api must not import seed/ or @kit/seed-*
 * - seed/fkapi must not import @kit/db
 * - Public code (apps/, packages/ and the API image) must not reach the source-specific part of
 *   the ingest, @kit/ingest in packages/ingest. It builds on @kit/ingest-core, never the reverse.
 *
 * Usage: node scripts/check-import-boundaries.mjs [repository root]
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SOURCE_PART = { name: "@kit/ingest", dir: "packages/ingest" };
const IMPORT_SPECIFIER = /(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\brequire\s*\(\s*)(["'])([^"'\n]+)\1/g;
const DEPENDENCY_FIELDS = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
];

function collectSourceFiles(dir) {
  try {
    statSync(dir);
  } catch {
    return [];
  }

  const entries = readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "dist") continue;
      files.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs|mts|cts)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const repoPath = (root, file) => path.relative(root, file).split(path.sep).join("/");

const inSourcePart = (relative) =>
  relative === SOURCE_PART.dir || relative.startsWith(`${SOURCE_PART.dir}/`);

function findViolations(root, dirs, patterns) {
  const violations = [];
  for (const file of dirs.flatMap((dir) => collectSourceFiles(path.join(root, dir)))) {
    const content = readFileSync(file, "utf8");
    for (const pattern of patterns) {
      if (pattern.test(content)) {
        violations.push(`${repoPath(root, file)}: ${pattern}`);
      }
    }
  }
  return violations;
}

/** The packages under apps/ and packages/ that must build without the source-specific part. */
function publicPackageDirs(root) {
  return ["apps", "packages"]
    .filter((group) => existsSync(path.join(root, group)))
    .flatMap((group) =>
      readdirSync(path.join(root, group), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => `${group}/${entry.name}`),
    )
    .filter((dir) => !inSourcePart(dir));
}

function reachesSourcePart(root, file, specifier) {
  if (specifier === SOURCE_PART.name || specifier.startsWith(`${SOURCE_PART.name}/`)) {
    return true;
  }
  const target = specifier.startsWith(".")
    ? repoPath(root, path.resolve(path.dirname(file), specifier))
    : specifier;
  return inSourcePart(target);
}

function sourcePartImports(root, dir) {
  return collectSourceFiles(path.join(root, dir)).flatMap((file) =>
    [...readFileSync(file, "utf8").matchAll(IMPORT_SPECIFIER)]
      .map((match) => match[2])
      .filter((specifier) => reachesSourcePart(root, file, specifier))
      .map(
        (specifier) =>
          `${repoPath(root, file)}: imports "${specifier}" from the source-specific part`,
      ),
  );
}

function sourcePartDependency(root, dir) {
  const manifest = path.join(root, dir, "package.json");
  if (!existsSync(manifest)) return [];
  const json = JSON.parse(readFileSync(manifest, "utf8"));
  return DEPENDENCY_FIELDS.filter((field) => json[field]?.[SOURCE_PART.name]).map(
    (field) => `${dir}/package.json: ${field} names ${SOURCE_PART.name}`,
  );
}

/** The API image (root Dockerfile) is built without the source-specific part. */
function sourcePartInApiImage(root) {
  const dockerfile = path.join(root, "Dockerfile");
  if (!existsSync(dockerfile)) return [];
  return readFileSync(dockerfile, "utf8")
    .split(/\r?\n/)
    .filter((line) => /^\s*(?:COPY|ADD|RUN)\b/.test(line))
    .filter((line) => /(?:@kit|packages)\/ingest(?![-\w])/.test(line))
    .map((line) => `Dockerfile: uses the source-specific part: ${line.trim()}`);
}

/** Every boundary violation in the repository at `root`, one line each. */
export function boundaryViolations(root) {
  const clientViolations = findViolations(
    root,
    ["apps/mobile", "apps/web", "apps/admin"],
    [
      /@kit\/db/,
      /packages\/db/,
      /from ['"]@kit\/api(?!-contract)/,
      /from ['"]apps\/api/,
      /from ['"]\.\.\/\.\.\/api/,
    ],
  );
  const apiViolations = findViolations(
    root,
    ["apps/api"],
    [/from ['"]seed\//, /import ['"]seed\//, /from ['"]@kit\/seed-/, /import ['"]@kit\/seed-/],
  );
  const seedViolations = findViolations(
    root,
    ["seed/fkapi"],
    [
      /from ['"]@kit\/db/,
      /import ['"]@kit\/db/,
      /from ['"]packages\/db/,
      /import ['"]packages\/db/,
    ],
  );
  const sourcePartViolations = publicPackageDirs(root).flatMap((dir) => [
    ...sourcePartImports(root, dir),
    ...sourcePartDependency(root, dir),
  ]);
  return [
    ...clientViolations,
    ...apiViolations,
    ...seedViolations,
    ...sourcePartViolations,
    ...sourcePartInApiImage(root),
  ];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const violations = boundaryViolations(path.resolve(root));
  if (violations.length > 0) {
    console.error("Import boundary violations:");
    for (const violation of violations) console.error(violation);
    process.exit(1);
  }
  console.log("Import boundaries OK");
}
