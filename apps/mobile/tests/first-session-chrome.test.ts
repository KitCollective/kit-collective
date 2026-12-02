import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copy } from "@/locales";

const srcDir = join(__dirname, "../src/first-session");

function readFirstSession(file: string) {
  return readFileSync(join(srcDir, file), "utf8");
}

describe("first-session visual host chrome", () => {
  it("draws welcome and demo from the primitives, with no style sheet and no raw colour", () => {
    for (const file of ["welcome-screen.tsx", "demo-screen.tsx"]) {
      const source = readFirstSession(file);

      expect(source).toContain('from "@/ui"');
      expect(source).not.toContain("StyleSheet");
      expect(source).not.toContain("prototype-first-run");
      expect(source).not.toContain("FloatingTabBar");
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
  });

  it("keeps the Vision scan moment's timing and the demo off the network", () => {
    const moments = readFirstSession("brand-moments.ts");

    expect(moments).toContain("scanPassMs: 900");
    expect(moments).toContain("rowRevealMs: 260");
    for (const file of ["demo-screen.tsx", "demo.ts", "welcome-screen.tsx"]) {
      const source = readFirstSession(file);
      expect(source).not.toMatch(/@\/api\//);
      expect(source).not.toMatch(/\bfetch\(|startUnsignedVisionSuggest|apiClient|axios/);
    }
  });

  it("keeps boot loading a plain plate and never brings back the prize-jersey splash", () => {
    const loading = `${readFirstSession("splash-loading.tsx")}\n${readFirstSession("splash-loading-style.ts")}`;

    expect(loading).toContain("ActivityIndicator");
    expect(loading).toContain("color.fillPrimary");
    expect(loading).not.toContain("SplashBackdrop");
    expect(loading).not.toContain("splash-prize-jersey");
  });

  it("draws the door on the shared Sheet with a cross beside the title", () => {
    const door = readFirstSession("door-sheet.tsx");

    expect(door).toContain('from "@/ui"');
    expect(door).toContain("title={copy.firstSession.door.title}");
    expect(door).toContain('testID: "door-close"');
    // The e-mail field stays above the keyboard.
    expect(door).toContain("avoidKeyboard");
  });

  it("keeps a single Kom i gang door: e-mail, Fortsæt, secondary social with icon + text, locked copy", () => {
    const door = `${readFirstSession("door-sheet.tsx")}\n${readFirstSession("door-faces.tsx")}`;
    expect(door).toContain("copy.firstSession.door.emailLabel");
    expect(door).toContain("copy.firstSession.door.submit");
    expect(door).toContain("copy.firstSession.door.terms");
    expect(copy.firstSession.door.title).toBe("Kom i gang");
    expect(copy.firstSession.door.submit).toBe("Fortsæt");
    expect(copy.firstSession.door.terms).toContain("vilkårene og privatlivspolitikken");
    expect(door).toContain("<BrandMark provider={provider}");
    expect(door).toContain('variant="secondary"');
    expect(door).toContain("copy.firstSession.door.providers[provider]");
    expect(copy.firstSession.door.providers).toEqual({ google: "Google", facebook: "Facebook" });

    expect(door).not.toContain("emailStep");
    expect(door).not.toContain("doorStepCaption");
    expect(door).not.toContain("EMAIL_NEXT_LABEL");
    expect(door).not.toContain("EMAIL_CHANGE_LABEL");
    expect(door).not.toContain("doorEmailCtaLabel");
    expect(door).not.toContain("Adgangskode");
    expect(door).not.toContain("FORGOT_PASSWORD");
    expect(door).not.toContain("Apple");
    expect(door).not.toContain("Fortsæt med");
    expect(door).not.toContain("Gem kun på denne telefon");
    expect(door).not.toContain("prototype-first-run");
    expect(door).not.toContain("FloatingTabBar");
  });

  it("locks chooser chrome as the source sheet over welcome, without premium or tab bar", () => {
    const chooser = readFirstSession("chooser-screen.tsx");
    const sheet = readFirstSession("source-sheet.tsx");
    const source = copy.firstSession.source;

    expect(source.title).toBe("Tilføj trøje");
    expect(source.sentence).toContain("Op til tre billeder bliver én trøje");
    expect(source.options.camera.title).toBe("Tag billede");
    expect(source.options.library.title).toBe("Fotobibliotek");
    expect(source.options.files.title).toBe("Filer");
    expect(sheet).toContain("copy.firstSession.source.title");
    expect(sheet).toContain("copy.firstSession.source.sentence");
    expect(sheet).toContain("copy.firstSession.source.options[option.source]");
    expect(sheet).toContain("Sheet");
    expect(chooser).toContain("FirstSessionSourceSheet");
    expect(chooser).toContain("CaptureCameraSession");
    expect(chooser).toContain("createPersistedCaptureSession");
    expect(chooser).not.toContain("requestPremiumAccess");
    expect(chooser).not.toContain("FloatingTabBar");
  });

  it("keeps analysing on real Vision, with no hairline bar and no wash", () => {
    const analysing = readFirstSession("analysing-screen.tsx");
    const state = readFirstSession("analysis-state.ts");
    const chrome = `${analysing}\n${state}`;

    expect(copy.firstSession.analysing.title).toBe("Læser trøjen");
    expect(copy.firstSession.analysing.caption).toBe("Vi finder klub, sæson og type.");
    expect(copy.firstSession.analysing.fillSelf).toBe("Udfyld selv i stedet");
    for (const key of ["title", "caption", "fillSelf"]) {
      expect(state).toContain(`copy.firstSession.analysing.${key}`);
    }
    expect(analysing).toContain("buildIdentitySuggestRequest");
    expect(analysing).toContain("startUnsignedVisionSuggest");
    expect(chrome).not.toContain("PhotoSlot");
    expect(chrome).not.toContain("StyleSheet.hairlineWidth");
    expect(chrome).not.toContain("identity.wash");
    expect(chrome).not.toContain("FloatingTabBar");
  });
});
