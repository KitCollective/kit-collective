import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const pushNative = readFileSync(new URL("../src/notify/push-native.ts", import.meta.url), "utf8");

// Source text: the wiring is a side effect on the native module and has no other seam.
describe("push native", () => {
  it("keeps a push that arrives while the app is open from being shown", () => {
    expect(pushNative).toMatch(/^Notifications\.setNotificationHandler\(null\);$/m);
  });
});
