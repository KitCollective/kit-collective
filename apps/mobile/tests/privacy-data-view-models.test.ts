import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CollectionJersey } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import { legalRows } from "../src/links/legal-links";
import { copy } from "../src/locales";
import { settings as settingsEn } from "../src/locales/en/settings";
import { exportPreview } from "../src/profile/export-view-model";
import { helpContact, helpQuestions } from "../src/profile/help-view-model";

// Wiring: the screen draws both answers from the first session's COOKIE_ACTIONS, whose equal
// weight and effect are tested in first-session-cookies.test.ts.
describe("Data og samtykke", () => {
  const screen = readFileSync(join(__dirname, "../app/(tabs)/profile/data-consent.tsx"), "utf8");

  it("draws Accept and Refuse from the one equal-weight definition, and no primary button", () => {
    expect(screen).toContain("COOKIE_ACTIONS");
    expect(screen).toContain("variant={action.variant}");
    expect(screen).not.toContain('variant="primary"');
    expect(copy.firstSession.cookies.actions).toEqual({
      accept: "Acceptér alle",
      essential: "Kun nødvendige",
    });
  });
});

describe("links that do not exist yet", () => {
  it("shows no terms or privacy policy row until there is an address", () => {
    expect(legalRows({ terms: null, privacy: null })).toEqual([]);
    expect(legalRows({ terms: null, privacy: "https://example.test/privatliv" })).toEqual([
      { id: "privacy", title: "Privatlivspolitik", url: "https://example.test/privatliv" },
    ]);
  });

  it("offers no way to write until there is a support address", () => {
    expect(helpContact(null)).toEqual([]);
    expect(helpContact("hjaelp@example.test").map((action) => action.url)).toEqual([
      "mailto:hjaelp@example.test",
      "mailto:hjaelp@example.test?subject=Fejl%20i%20KitCollective",
    ]);
  });
});

describe("Hjælp og kontakt", () => {
  it("answers the five short questions, naming the store the subscription is held in", () => {
    const questions = helpQuestions("android");

    expect(questions.map((question) => question.id)).toEqual([
      "visible",
      "bids",
      "block",
      "messages",
      "subscription",
    ]);
    expect(questions.at(-1)?.answer).toContain("Google Play");
    expect(helpQuestions("ios").at(-1)?.answer).toContain("App Store");
  });

  it("says Staff reads only a reported conversation, with a reason, and records every read (ADR-0075)", () => {
    const messages = helpQuestions("ios").find((question) => question.id === "messages");

    expect(messages?.question).toBe("Kan KitCollective læse mine beskeder?");
    expect(messages?.answer).toBe(
      "Kun hvis en samler anmelder jeres samtale. Så kan en medarbejder hos KitCollective læse netop den samtale for at behandle anmeldelsen. Det kræver en begrundelse, og hver læsning bliver registreret med medarbejderens navn. En samtale, som ingen har anmeldt, læser vi aldrig.",
    );
    expect(settingsEn.help.questions.messages).toEqual({
      question: "Can KitCollective read my messages?",
      answer:
        "Only if a collector reports your conversation. Then someone at KitCollective can read that one conversation to handle the report. It takes a reason, and every read is recorded with their name. We never read a conversation nobody has reported.",
    });
  });
});

describe("Hent din samling", () => {
  function jersey(id: string, overrides: Partial<CollectionJersey> = {}) {
    // SAFETY: the preview reads only the side, season, player, size, condition and photos.
    return {
      id,
      clubLabel: "Toulouse",
      nationalTeamLabel: null,
      seasonLabel: "2024/25",
      playerLabel: "Nicolaisen",
      playerNumber: 2,
      size: "l",
      condition: 9,
      photos: [
        { id: `${id}-back`, role: "back", photoUrl: `/p/${id}-back` },
        { id: `${id}-front`, role: "front", photoUrl: `/p/${id}-front` },
      ],
      ...overrides,
    } as CollectionJersey;
  }

  it("previews the first four jerseys and counts the rest", () => {
    const preview = exportPreview(["a", "b", "c", "d", "e", "f"].map((id) => jersey(id)));

    expect(preview.title).toBe("6 trøjer i én liste");
    expect(preview.rows.map((row) => row.id)).toEqual(["a", "b", "c", "d"]);
    expect(preview.more).toBe("og 2 trøjer mere");
    expect(preview.rows[0]).toMatchObject({
      name: "Toulouse 2024/25",
      player: "Nicolaisen 2",
      size: "Str. L",
      condition: "Stand 9",
      photoPath: "/p/a-front",
    });
  });

  it("says one jersey in the singular and nothing more", () => {
    const preview = exportPreview([jersey("a", { playerLabel: null, playerNumber: null })]);

    expect(preview.title).toBe("1 trøje i én liste");
    expect(preview.more).toBeNull();
    expect(preview.rows[0]?.player).toBeNull();
  });
});
