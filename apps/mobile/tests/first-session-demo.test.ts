import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEMO_MEASURED_SECONDS,
  DEMO_ROW_KEYS,
  demoResolvedRows,
  demoRowValue,
  demoSecondsLabel,
  demoTimeline,
  EXAMPLE_JERSEYS,
  exampleById,
} from "../src/first-session/demo";
import { motionGate } from "../src/first-session/motion-gate";
import {
  DEMO_EXAMPLE_MARK,
  exampleTileLabel,
  WELCOME_HAVE_ACCOUNT_LABEL,
  WELCOME_HEADLINE_LINES,
  WELCOME_START_LABEL,
} from "../src/first-session/welcome-copy";
import { buildTheme } from "../src/kit-theme/theme";
import { exampleRailStyle } from "../src/ui/example-rail-style";

const mobileRoot = join(__dirname, "..");
const light = buildTheme({ scheme: "light", reduceMotion: false });

function source(file: string) {
  return readFileSync(join(mobileRoot, "src/first-session", file), "utf8");
}

describe("the welcome", () => {
  it("says it in two lines, with one way to start and a way into an account", () => {
    expect(WELCOME_HEADLINE_LINES).toEqual(["Hæng din", "samling op"]);
    expect(WELCOME_START_LABEL).toBe("Kom i gang");
    expect(WELCOME_HAVE_ACCOUNT_LABEL).toBe("Jeg har allerede en konto");

    const welcome = source("welcome-screen.tsx");
    // One filled action: the account line is a text button.
    expect(welcome.match(/<Button/g)).toHaveLength(2);
    expect(welcome.match(/variant="text"/g)).toHaveLength(1);
    expect(welcome).not.toContain("Brug mit eget foto");
  });

  it("starts with the collector's own photo", () => {
    const host = readFileSync(join(mobileRoot, "app/(first-session)/index.tsx"), "utf8");
    const welcome = host.slice(host.indexOf("<WelcomeScreen"), host.indexOf("<DemoScreen"));

    expect(welcome).toMatch(/onStart=\{\(\) => dispatch\(\{ type: "startAdd" \}\)\}/);
    expect(welcome).toContain("onHaveAccount={() => openDoor()}");
    expect(welcome).toContain('type: "startDemo"');
  });

  it("hangs the rail's slices side by side under a rail line of the theme's thickness", () => {
    const style = exampleRailStyle(light);

    expect(style.line).toEqual({ height: light.size.rail, backgroundColor: light.color.rail });
    expect(style.row.flexDirection).toBe("row");
    expect(style.slice.flex).toBe(1);
    expect(style.slice.borderBottomLeftRadius).toBe(light.radius.sm);
    expect(Object.keys(style.slice)).not.toContain("borderTopLeftRadius");
  });
});

describe("demo example jerseys", () => {
  it("offers five examples of a made-up club, each with a season and a type", () => {
    expect(EXAMPLE_JERSEYS).toHaveLength(5);
    expect(new Set(EXAMPLE_JERSEYS.map((jersey) => jersey.id)).size).toBe(5);
    for (const jersey of EXAMPLE_JERSEYS) {
      expect(exampleById(jersey.id)).toBe(jersey);
      expect(demoRowValue(jersey, "club")).toBe("Eksempel FC");
      expect(demoRowValue(jersey, "season")).toMatch(/^\d{4}\/\d{2}$/);
      expect(demoRowValue(jersey, "type").length).toBeGreaterThan(0);
    }
  });

  it("names each slice by what trying it shows", () => {
    expect(exampleTileLabel("Eksempel FC", "2011/12", "Hjemme")).toBe(
      "Prøv med Eksempel FC 2011/12, Hjemme",
    );
  });

  it("bundles one photo per example and nothing else", () => {
    const dir = join(mobileRoot, "assets/first-session");
    const files = readdirSync(dir).sort();
    const required = [...source("example-photos.ts").matchAll(/assets\/first-session\/([^"]+)/g)]
      .map((match) => String(match[1]))
      .sort();

    expect(files).toHaveLength(EXAMPLE_JERSEYS.length);
    expect(required).toEqual(files);
    for (const name of files) {
      expect(existsSync(join(dir, name))).toBe(true);
      expect(statSync(join(dir, name)).size).toBeLessThan(300_000);
    }
  });
});

describe("demo timeline", () => {
  it("lets the scan line pass once, then resolves club, season and type in order", () => {
    const timeline = demoTimeline(false);
    const [club, season, type] = timeline.rowAtMs;

    expect(DEMO_ROW_KEYS).toEqual(["club", "season", "type"]);
    expect(club).toBe(900);
    expect(club).toBeLessThan(season);
    expect(season).toBeLessThan(type);
    expect(demoResolvedRows(timeline, club - 1)).toEqual([]);
    expect(demoResolvedRows(timeline, club)).toEqual(["club"]);
    expect(demoResolvedRows(timeline, type)).toEqual(["club", "season", "type"]);
  });

  it("Reduce Motion does not wait for a scan line and reaches the same end state", () => {
    const calm = demoTimeline(true);
    const lively = demoTimeline(false);

    expect(calm.rowAtMs[0]).toBeLessThan(lively.rowAtMs[0]);
    expect(demoResolvedRows(calm, calm.doneAtMs)).toEqual([...DEMO_ROW_KEYS]);
    expect(demoResolvedRows(lively, lively.doneAtMs)).toEqual([...DEMO_ROW_KEYS]);
  });
});

describe("demo seconds counter", () => {
  it("is hidden until a measured Vision time is configured", () => {
    expect(DEMO_MEASURED_SECONDS).toBe(null);
    expect(demoSecondsLabel(DEMO_MEASURED_SECONDS)).toBe(null);
    expect(demoSecondsLabel(0)).toBe(null);
    expect(demoSecondsLabel(Number.NaN)).toBe(null);
  });

  it("shows the measured value once supplied", () => {
    expect(demoSecondsLabel(7)).toBe("Læst på 7 sek.");
  });
});

describe("demo marks the jersey as an example and never saves it", () => {
  it("the result screen shows the example mark, Kom i gang and Prøv en anden trøje", () => {
    const screen = source("demo-screen.tsx");

    expect(DEMO_EXAMPLE_MARK).toBe("Eksempel, ikke gemt");
    expect(screen).toContain("DEMO_EXAMPLE_MARK");
    expect(screen).toContain("DEMO_MEASURED_SECONDS");
    // Both actions are there from the first frame: motion never blocks input.
    expect(screen).toContain('testID="demo-start"');
    expect(screen).toContain('testID="demo-another"');
    expect(screen).not.toContain("disabled");
    // No crest: the club is made up.
    expect(screen).not.toContain("Crest");
  });

  it("works with network off: no api import, no Vision, no persistence in the demo modules", () => {
    for (const file of ["demo.ts", "demo-screen.tsx", "welcome-screen.tsx", "example-photos.ts"]) {
      const text = source(file);
      expect(text).not.toMatch(/from "@\/(api|capture|auth)\//);
      expect(text).not.toMatch(/\bfetch\(|XMLHttpRequest|saveUserJersey|expo-sqlite/);
    }
  });
});

describe("motion waits for the Reduce Motion setting", () => {
  it("is not ready while the OS has not answered, then carries the answer", () => {
    expect(motionGate(null)).toEqual({ ready: false });
    expect(motionGate(true)).toEqual({ ready: true, reduceMotion: true });
    expect(motionGate(false)).toEqual({ ready: true, reduceMotion: false });
  });

  it("the demo gates on the loaded setting and never uses the eager hook", () => {
    const screen = source("demo-screen.tsx");

    expect(screen).toContain("useReduceMotionSetting");
    expect(screen).toContain("motionGate(");
    expect(screen).toContain("gate.ready");
    expect(screen).not.toMatch(/\buseReduceMotion\b/);
  });
});
