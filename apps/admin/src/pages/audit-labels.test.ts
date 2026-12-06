import { describe, expect, it } from "vitest";
import { auditTargetPath } from "./audit-labels.js";

/** An audit record opens the place its target lives in since the Admin 2.0 shell (ticket 41). */
describe("Audit target addresses", () => {
  it.each([
    ["report", "/reports"],
    ["offer", "/offer"],
    ["auth_detection", "/security?view=detections"],
  ] as const)("opens a %s target at %s", (type, path) => {
    expect(auditTargetPath({ type, id: null, label: null })).toBe(path);
  });
});
