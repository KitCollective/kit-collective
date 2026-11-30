import { describe, expect, it } from "vitest";
import { isValidEmail, socialCancelledMessage } from "../src/first-session/door-email";
import { copy } from "../src/locales";

describe("first-session door copy", () => {
  it("locks the single Kom i gang sheet copy", () => {
    expect(copy.firstSession.door.title).toBe("Kom i gang");
    expect(copy.firstSession.door.submit).toBe("Fortsæt");
    expect(copy.firstSession.door.divider).toBe("eller");
    expect(copy.firstSession.door.providers).toEqual({ google: "Google", facebook: "Facebook" });
    expect(copy.firstSession.door.terms).toContain("vilkårene");
    expect(copy.firstSession.door.terms).toContain("privatlivspolitikken");
    expect(copy.firstSession.door.emailInvalid).toBe("Skriv en gyldig e-mail");
  });

  it("names the provider in the cancelled-login toast", () => {
    expect(socialCancelledMessage("google")).toBe("Google-login blev afbrudt");
    expect(socialCancelledMessage("facebook")).toBe("Facebook-login blev afbrudt");
  });
});

describe("isValidEmail", () => {
  it.each(["a@b.dk", "dig@eksempel.dk", "  dig@eksempel.dk  ", "navn.efternavn+tag@mail.co.uk"])(
    "accepts %j",
    (value) => {
      expect(isValidEmail(value)).toBe(true);
    },
  );

  it.each([
    "",
    "   ",
    "dig",
    "dig@",
    "@eksempel.dk",
    "dig@eksempel",
    "dig@eksempel.",
    "a b@c.dk",
    "a@@b.dk",
  ])("rejects %j", (value) => {
    expect(isValidEmail(value)).toBe(false);
  });
});
