import { describe, expect, it } from "vitest";
import { landingHaptic } from "../../src/capture/stage-finale-model";
import { suggestionHaptic } from "../../src/capture/stage-rows-model";
import { STAGE_HAPTICS } from "../../src/capture/stageBeats";
import { buildTheme, type HapticToken } from "../../src/kit-theme/theme";

const theme = buildTheme({ scheme: "light", reduceMotion: false });
/** What the device plays for a moment, as the theme assigns it. */
const played = (token: HapticToken | null) => (token ? theme.haptic[token] : null);

describe("the add flow's haptics (design lock: only what the Collector causes, plus the payoff)", () => {
  it("the tap on Sortér plays a light impact with the lift", () => {
    expect(played(STAGE_HAPTICS.sort)).toBe("light");
  });

  it("choosing a season suggestion plays a selection tick", () => {
    const option = { id: "s-1", label: "2011/12", short: "11/12" };
    expect(played(suggestionHaptic({ kind: "season", option }))).toBe("selection");
  });

  it("a kit-type suggestion is not one of the four moments", () => {
    const option = { id: "home" as const, label: "Hjemme", short: "Hjemme" };
    expect(suggestionHaptic({ kind: "type", option })).toBeNull();
  });

  it("the big number landing on the jerseys saved plays success", () => {
    expect(played(landingHaptic({ saved: 5, landed: null }))).toBe("success");
  });

  it("plays error instead when none got up", () => {
    expect(played(landingHaptic({ saved: 0, landed: null }))).toBe("error");
  });

  it("plays once per number: a skip to the end after the landing stays quiet", () => {
    expect(landingHaptic({ saved: 5, landed: 5 })).toBeNull();
    expect(landingHaptic({ saved: 0, landed: 0 })).toBeNull();
  });

  it("a retry that hangs more lands a new number, with success", () => {
    expect(played(landingHaptic({ saved: 7, landed: 5 }))).toBe("success");
  });
});
