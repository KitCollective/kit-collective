import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { e2eSignInFrom } from "../src/auth/e2e-sign-in";

const args: Record<string, unknown> = {
  kitE2eEmail: "e2e-collector@local.test",
  kitE2eCode: "code-012345",
};
const from = (over: Partial<Parameters<typeof e2eSignInFrom>[0]> = {}) =>
  e2eSignInFrom({
    flag: "1",
    apiUrl: "http://localhost:3000",
    read: (key) => args[key],
    ...over,
  });

describe("e2eSignInFrom", () => {
  it("reads the address and the code, leading zero kept", () => {
    expect(from()).toEqual({ email: "e2e-collector@local.test", code: "012345" });
  });

  it.each([undefined, "", "0", "true"])("stays shut when the build flag is %j", (flag) => {
    expect(from({ flag })).toBeNull();
  });

  it.each([
    undefined,
    "https://api.kitcollective.app",
    "http://localhost.evil.example",
    "http://127.0.0.1.evil.example",
    "http://10.0.0.5:3000",
  ])("stays shut against %j", (apiUrl) => {
    expect(from({ apiUrl })).toBeNull();
  });

  it("stays shut without launch arguments", () => {
    expect(from({ read: () => undefined })).toBeNull();
  });

  it("refuses a code without its prefix", () => {
    expect(from({ read: (key) => (key === "kitE2eCode" ? "012345" : args[key]) })).toBeNull();
  });

  it("is switched on by the Device flow build only", () => {
    const root = path.resolve(__dirname, "..");
    const read = (file: string) => readFileSync(path.join(root, file), "utf8");

    expect(read(".maestro/build-local.sh")).toContain("EXPO_PUBLIC_E2E_SIGN_IN=1");
    for (const file of ["eas.json", "app.config.js", "app.json"]) {
      expect(read(file), file).not.toContain("EXPO_PUBLIC_E2E_SIGN_IN");
    }
  });
});
