/**
 * Whether two write scopes may touch the same file. Conservative on purpose: when the globs cannot
 * be told apart cheaply, they overlap. `*` stays inside one path segment and `**` spans any number,
 * as in the pull request scope check. Companion test paths under apps/ and packages/ never count
 * (docs/agents/write-scope.md).
 */
export function writeScopesOverlap(a: readonly string[], b: readonly string[]): boolean {
  const left = a.filter((glob) => !isCompanion(glob));
  const right = b.filter((glob) => !isCompanion(glob));
  return left.some((x) => right.some((y) => globsOverlap(x, y)));
}

const COMPANION_ROOTS = ["apps/", "packages/", "**/"];

function isCompanion(glob: string): boolean {
  if (!COMPANION_ROOTS.some((root) => glob.startsWith(root))) return false;
  const segments = glob.split("/");
  return segments.includes("tests") || (segments.at(-1) ?? "").includes(".test.");
}

function globsOverlap(a: string, b: string): boolean {
  const x = a.split("/");
  const y = b.split("/");
  const shared = Math.min(x.length, y.length);
  for (let i = 0; i < shared; i++) {
    const s = x[i] ?? "";
    const t = y[i] ?? "";
    if (s.includes("**") || t.includes("**")) return true;
    if (!segmentsOverlap(s, t)) return false;
  }
  if (x.length === y.length) return true;
  // The shorter one ends first: a literal last segment may be a folder holding the longer path.
  const shorter = x.length < y.length ? x : y;
  return !(shorter.at(-1) ?? "").includes("*");
}

function segmentsOverlap(s: string, t: string): boolean {
  if (s === t) return true;
  if (/[?[{]/.test(s + t)) return true;
  if (!s.includes("*") && !t.includes("*")) return false;
  const [sHead, sTail] = ends(s);
  const [tHead, tTail] = ends(t);
  const headsAgree = sHead.startsWith(tHead) || tHead.startsWith(sHead);
  const tailsAgree = sTail.endsWith(tTail) || tTail.endsWith(sTail);
  return headsAgree && tailsAgree;
}

/** The literal text before the first star and after the last, or the whole segment twice. */
function ends(segment: string): readonly [string, string] {
  const first = segment.indexOf("*");
  if (first === -1) return [segment, segment];
  return [segment.slice(0, first), segment.slice(segment.lastIndexOf("*") + 1)];
}
