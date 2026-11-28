import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const manipulator = dirname(require.resolve("expo-image-manipulator/package.json"));

// The hosted iOS Simulator starved the library's `.background` tasks past the
// 45 s photo budget, so patches/expo-image-manipulator@*.patch raises them.
describe("expo-image-manipulator patch", () => {
  it("runs no manipulation at background priority", () => {
    const context = readFileSync(join(manipulator, "ios/ImageManipulatorContext.swift"), "utf8");
    expect(context).toContain("Task(priority: .userInitiated)");
    expect(context).not.toContain("Task(priority: .background)");
  });

  // Expo links the shipped XCFramework by default, which would ignore the patch.
  it("is compiled from source on iOS", () => {
    expect(require("../package.json")).toMatchObject({
      expo: { autolinking: { ios: { buildFromSource: ["expo-image-manipulator"] } } },
    });
  });
});
