import { describe, expect, it } from "vitest";
import { analysisState } from "@/first-session/analysis-state";
import { buildTheme } from "@/kit-theme/theme";
import { factLineStyle } from "@/ui/fact-line-style";
import { photoStageStyle } from "@/ui/photo-stage-style";

const light = buildTheme({ scheme: "light", reduceMotion: false });

describe("own-photo analysis states", () => {
  it("reading says what is happening and offers to fill in instead", () => {
    expect(analysisState("reading")).toEqual({
      title: "Læser trøjen",
      body: "Vi finder klub, sæson og type.",
      scanning: true,
      actions: [{ id: "fill-self", label: "Udfyld selv i stedet", variant: "text" }],
    });
  });

  it("failed keeps one primary action and a way to try another photo", () => {
    expect(analysisState("failed")).toEqual({
      title: "Vision kunne ikke genkende trøjen",
      body: "Dit foto er stadig her. Udfyld selv, eller prøv et andet foto.",
      scanning: false,
      actions: [
        { id: "fill-self", label: "Udfyld selv", variant: "primary" },
        { id: "try-another", label: "Prøv et andet foto", variant: "secondary" },
      ],
    });
  });
});

describe("photo stage and fact lines", () => {
  it("lets the photo take the room that is left, with the tile corners", () => {
    expect(photoStageStyle(light, { failed: false }).frame).toMatchObject({
      flex: 1,
      borderRadius: light.radius.lg,
      borderWidth: 0,
    });
  });

  it("outlines the photo in danger when it could not be read", () => {
    expect(photoStageStyle(light, { failed: true }).frame.borderColor).toBe(light.color.danger);
  });

  it("draws a hairline between facts and none after the last", () => {
    expect(factLineStyle(light, { last: false }).row.borderBottomWidth).toBe(1);
    expect(factLineStyle(light, { last: true }).row.borderBottomWidth).toBe(0);
  });
});
