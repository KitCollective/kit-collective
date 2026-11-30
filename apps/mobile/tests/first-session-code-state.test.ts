import { describe, expect, it } from "vitest";
import { codeStepState } from "@/first-session/code-entry";
import { emailError } from "@/first-session/door-email";
import { buildTheme } from "@/kit-theme/theme";
import { copy } from "@/locales";
import { codeFieldStyle } from "@/ui/code-field-style";

const light = buildTheme({ scheme: "light", reduceMotion: false });

describe("code errors have a state", () => {
  it("a wrong code says so and offers resend at once", () => {
    expect(codeStepState("wrong", 0)).toEqual({
      error: copy.firstSession.code.wrong,
      editable: true,
      resend: { label: "Send igen", disabled: false, primary: false },
    });
  });

  it("an expired code closes the boxes and makes a new code the primary action", () => {
    expect(codeStepState("expired", 0)).toEqual({
      error: copy.firstSession.code.expired,
      editable: false,
      resend: { label: "Send ny kode", disabled: false, primary: true },
    });
  });

  it("counts down before a code can be sent again", () => {
    expect(codeStepState("idle", 42)).toEqual({
      error: null,
      editable: true,
      resend: { label: "Send igen om 0:42", disabled: true, primary: false },
    });
  });

  it("does not take digits while a code is being checked", () => {
    expect(codeStepState("verifying", 0).editable).toBe(false);
  });

  it("marks every box in danger when the code is wrong", () => {
    const style = codeFieldStyle(light, { error: true });

    expect(style.cell.borderColor).toBe(light.color.danger);
    expect(style.activeCell.borderColor).toBe(light.color.danger);
    expect(codeFieldStyle(light).cell.borderColor).toBe("transparent");
  });
});

describe("an invalid e-mail has a state", () => {
  it("names the problem and leaves a good address alone", () => {
    expect(emailError("ikke-en-mail")).toBe(copy.firstSession.door.emailInvalid);
    expect(emailError("dig@eksempel.dk")).toBeNull();
  });
});
