import { describe, expect, it } from "vitest";
import { type HapticEngine, playHaptic } from "@/kit-theme/haptics";
import { buildTheme, type HapticKind } from "@/kit-theme/theme";

const theme = buildTheme({ scheme: "light", reduceMotion: false });

function recordingEngine(played: HapticKind[], fail = false): HapticEngine {
  const play = (kind: HapticKind) => () => {
    played.push(kind);
    return fail ? Promise.reject(new Error("unavailable")) : Promise.resolve();
  };
  return {
    selection: play("selection"),
    light: play("light"),
    medium: play("medium"),
    success: play("success"),
    error: play("error"),
  };
}

describe("playHaptic", () => {
  it("plays the haptic the theme assigns to each moment", () => {
    const played: HapticKind[] = [];
    for (const token of ["step", "commit", "landing", "success", "error"] as const) {
      playHaptic(recordingEngine(played), theme, token);
    }
    expect(played).toEqual(["selection", "light", "medium", "success", "error"]);
  });

  it("stays quiet when the device cannot vibrate", async () => {
    const played: HapticKind[] = [];
    expect(() => playHaptic(recordingEngine(played, true), theme, "step")).not.toThrow();
    await Promise.resolve();
    expect(played).toEqual(["selection"]);
  });
});
