import { createHash } from "node:crypto";
import { CONSENT_TEXT_VERSIONS } from "@kit/domain";
import { describe, expect, it } from "vitest";

/**
 * One fingerprint per published consent text version. A failure means a text people may already
 * have agreed to was changed or removed: restore it and publish the change as a new version.
 * Add a line here for a new version; never change an existing one.
 */
const PUBLISHED: Record<string, string> = {
  "newsletter-da-1": "2aea9c5b2a9805f7e68590ee776d7dd63891abf307d56174dffa60fecd3d8a49",
};

const fingerprint = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

describe("published consent text versions", () => {
  it("are exactly the ones recorded here, unchanged", () => {
    const current = Object.fromEntries(
      Object.entries(CONSENT_TEXT_VERSIONS).map(([id, version]) => [id, fingerprint(version)]),
    );

    expect(current).toEqual(PUBLISHED);
  });

  it("start with the consent text approved for newsletter-da-1", () => {
    expect(CONSENT_TEXT_VERSIONS["newsletter-da-1"].consentText).toBe(
      "Kommer til iPhone og Android. Når du skriver dig op, siger du ja til, at KitCollective må sende dig markedsføring pr. e-mail: besked når appen er klar og vores nyhedsbrev om appen, fodboldtrøjer og historier fra samlingerne, tips til din samling og tilbud på KitCollective Plus. For at give dig en bedre oplevelse registrerer vi, om du åbner vores mails og klikker på links, og kan se det for din e-mailadresse. Får du en konto, må indholdet tilpasses din samling og dine ønsker. Du kan altid trække dit samtykke tilbage.",
    );
  });
});
