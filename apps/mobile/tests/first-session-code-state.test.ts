import { describe, expect, it } from "vitest";
import { CODE_EXPIRED_MESSAGE, CODE_WRONG_MESSAGE } from "@/first-session/code-copy";
import { codeStepState } from "@/first-session/code-entry";
import { DOOR_EMAIL_INVALID, emailError } from "@/first-session/door-copy";
import { buildTheme } from "@/kit-theme/theme";
import { codeFieldStyle } from "@/ui/code-field-style";

const light = buildTheme({ scheme: "light", reduceMotion: false });

describe("code errors have a state", () => {
  it("a wrong code says so and offers resend at once", () => {
    expect(codeStepState("wrong", 0)).toEqual({
      error: CODE_WRONG_MESSAGE,
      editable: true,
      resend: { label: "Send igen", disabled: false, primary: false },
    });
  });

  it("an expired code closes the boxes and makes a new code the primary action", () => {
    expect(codeStepState("expired", 0)).toEqual({
      error: CODE_EXPIRED_MESSAGE,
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
    expect(emailError("ikke-en-mail")).toBe(DOOR_EMAIL_INVALID);
    expect(emailError("dig@eksempel.dk")).toBeNull();
  });
});
