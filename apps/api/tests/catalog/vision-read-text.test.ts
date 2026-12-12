import { describe, expect, it } from "vitest";
import {
  parseVisionReadText,
  type VisionReadText,
  visionReadMatchText,
} from "../../src/catalog/vision-read-text.js";

describe("Vision read text that may be embedded", () => {
  it("keeps the structured read fields", () => {
    const read = parseVisionReadText({
      clubHint: "Brøndby IF",
      clubHintAlts: ["BIF"],
      seasonHint: "2024/25",
      kitType: "home",
      manufacturerHint: "Hummel",
    });

    expect(read).toEqual({
      clubHint: "Brøndby IF",
      clubHintAlts: ["BIF"],
      seasonHint: "2024/25",
      kitType: "home",
      manufacturerHint: "Hummel",
    });
    expect(visionReadMatchText(read)).toBe(
      "team: Brøndby IF | BIF; season: 2024/25; type: home; manufacturer: Hummel",
    );
  });

  it.each([
    ["a printed player name", { clubHint: "FCK", playerHint: "Rasmus Falk" }],
    ["a printed number", { clubHint: "FCK", playerNumberHint: "33" }],
    ["the raw model output", { clubHint: "FCK", visionRaw: '{"clubHint":"FCK"}' }],
    ["photo bytes", { clubHint: "FCK", photo: new Uint8Array([255, 216, 255]) }],
    ["a sponsor or free text", { clubHint: "FCK", note: "my dad's shirt" }],
  ])("refuses %s", (_name, input) => {
    expect(() => parseVisionReadText(input)).toThrow(/not an allowed Vision read field/);
  });

  it.each([
    ["an image as a data URL", { clubHint: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ" }],
    ["base64 bytes", { clubHint: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk" }],
    ["bytes in a field", { clubHint: new Uint8Array([1, 2, 3]) }],
    ["an e-mail address", { clubHint: "nicklas@example.com" }],
    ["a phone number", { clubHint: "FCK +45 12 34 56 78" }],
    ["text longer than a name", { clubHint: "F".repeat(81) }],
    ["a kit type outside the catalog", { kitType: "training" }],
    ["control characters", { clubHint: "FCK\u0000" }],
    ["no read field at all", {}],
    ["no object", "FCK 2024/25"],
  ])("refuses %s", (_name, input) => {
    expect(() => parseVisionReadText(input)).toThrow();
  });

  it.each(["2024-25", "2024 - 25", "1999-2000", "2024/25", "2024"])(
    "keeps a season written as %s",
    (seasonHint) => {
      expect(parseVisionReadText({ seasonHint }).seasonHint).toBe(seasonHint);
    },
  );

  it.each([
    ["a phone number in the season field", { seasonHint: "12-34-56-78" }],
    ["a season-shaped number with a country code", { seasonHint: "+45 2024-2025" }],
    ["a phone number after a season", { clubHint: "FCK 2024-25 12 34 56 78" }],
  ])("still refuses %s", (_name, input) => {
    expect(() => parseVisionReadText(input)).toThrow(/looks like a phone number/);
  });

  it("has no type for a field outside the list", () => {
    // @ts-expect-error playerHint is printed personal text and is not a Vision read field here.
    const read: VisionReadText = { clubHint: "FCK", playerHint: "Rasmus Falk" };
    expect(read).toBeDefined();
  });
});
