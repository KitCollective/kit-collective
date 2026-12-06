import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const capture = join(__dirname, "../../src/capture");
const read = (file: string) => readFileSync(join(capture, file), "utf8");

// The stage shows every picked photo at once: the pile, then the stacks in beat 3. A full-size
// decode of a 12 MP photo is ~48 MB, so a hundred of them took the app past iOS's memory limit
// right as beat 3 began (iPhone, 104 photos, 2026-12-04).
describe("Stage photo memory", () => {
  it("decodes each stage photo at the size it is shown, not at full size", () => {
    const photo = read("stage-photo.tsx");

    expect(photo).toContain('from "expo-image"');
    expect(photo).toContain("enforceEarlyResizing");
  });

  it.each(["stage-scene.tsx", "stage-rows.tsx", "stage-finale.tsx"])(
    "%s shows photos only through StagePhoto",
    (file) => {
      const source = read(file);

      expect(source).not.toContain('from "expo-image"');
      expect(source).toContain("<StagePhoto");
    },
  );

  it("does not prefetch the session's full-size photos", () => {
    const screen = read("stage-screen.tsx");

    expect(screen).not.toContain("Image.prefetch");
  });
});
