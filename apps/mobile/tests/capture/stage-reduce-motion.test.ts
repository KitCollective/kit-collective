import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CAPTURE = join(__dirname, "../../src/capture");
/** The add flow's one stage: every component file of beats 1–5. */
const stageFiles = readdirSync(CAPTURE)
  .filter((name) => name.startsWith("stage-") && name.endsWith(".tsx"))
  .map((name) => ({ name, source: readFileSync(join(CAPTURE, name), "utf8") }));

/** Each `FadeIn…` builder chain in `source`, with the text just before it. */
function fadeInChains(source: string): { chain: string; before: string }[] {
  const chains: { chain: string; before: string }[] = [];
  let from = source.indexOf("FadeIn");
  while (from !== -1) {
    let end = from + "FadeIn".length;
    // Follow `.method(...)` links, across line breaks, with balanced parentheses.
    for (;;) {
      const rest = source.slice(end);
      const link = rest.match(/^\s*\.[A-Za-z]+\(/);
      if (!link) {
        break;
      }
      let depth = 1;
      let at = end + link[0].length;
      while (depth > 0 && at < source.length) {
        if (source[at] === "(") depth += 1;
        if (source[at] === ")") depth -= 1;
        at += 1;
      }
      end = at;
    }
    chains.push({
      chain: source.slice(from, end),
      before: source.slice(Math.max(0, from - 40), from).replace(/\s+/g, " "),
    });
    from = source.indexOf("FadeIn", end);
  }
  return chains.filter(({ chain }) => chain !== "FadeIn" || false);
}

describe("reduce motion on the stage: fades stay fades", () => {
  it("finds the stage's component files", () => {
    expect(stageFiles.map((file) => file.name)).toEqual(
      expect.arrayContaining(["stage-scene.tsx", "stage-rows.tsx", "stage-finale.tsx"]),
    );
  });

  // Reanimated skips a timing (and its delay) when the system's Reduce Motion is on, unless told
  // not to. The stage's reduced version is made of fades, which are not motion, so a reduced fade
  // that Reanimated skipped would turn the designed fade into a cut.
  it("every opacity fade goes through stageFade, which Reanimated never skips", () => {
    for (const { name, source } of stageFiles) {
      const direct = source.match(/withTiming\([^)]*timing\.fade[^)]*\)/g) ?? [];
      expect({ name, direct }).toEqual({ name, direct: [] });
    }
    const helper = readFileSync(join(CAPTURE, "stage-fade.ts"), "utf8");
    expect(helper).toMatch(/withTiming\([^;]*reduceMotion: ReduceMotion\.Never/s);
    expect(helper).toMatch(/withDelay\([^;]*ReduceMotion\.Never\)/s);
  });

  it("a layout fade that also plays under reduce motion is never skipped", () => {
    for (const { name, source } of stageFiles) {
      for (const { chain, before } of fadeInChains(source)) {
        const fullMotionOnly = /undefined :\s*$/.test(before);
        if (!fullMotionOnly) {
          expect({ name, chain }).toEqual({
            name,
            chain: expect.stringContaining(".reduceMotion(ReduceMotion.Never)"),
          });
        }
      }
    }
  });
});

describe("haptics on the stage: the four moments only", () => {
  const calls = stageFiles.flatMap(({ name, source }) =>
    [...source.matchAll(/performHaptic\(theme, ([^)]*)\)|haptic=\{([^}]*)\}/g)].map(
      (match) => `${name}: ${match[1] ?? match[2]}`,
    ),
  );

  it("plays Sortér's impact, the season pick and the landing, and nothing on rows, stacks or the gather", () => {
    expect(calls.sort()).toEqual(
      [
        "stage-finale.tsx: token",
        "stage-rows.tsx: suggestionHaptic(pick) ?? undefined",
        "stage-screen.tsx: STAGE_HAPTICS.sort",
      ].sort(),
    );
  });

  it("the landing haptic is decided by landingHaptic", () => {
    const finale = stageFiles.find((file) => file.name === "stage-finale.tsx")?.source ?? "";
    expect(finale).toContain("landingHaptic(");
  });
});
