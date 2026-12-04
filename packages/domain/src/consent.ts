/** Values of the Consent ledger (`marketing_consent_event`). */
export const CONSENT_PURPOSES = ["newsletter", "launch"] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

export const CONSENT_CHANNELS = ["email"] as const;
export type ConsentChannel = (typeof CONSENT_CHANNELS)[number];

export const CONSENT_EVENTS = [
  "requested",
  "confirmation_sent",
  "confirmed",
  "withdrawn",
  "suppressed",
] as const;
export type ConsentEvent = (typeof CONSENT_EVENTS)[number];

export const CONSENT_SURFACES = [
  "web:hero",
  "web:closing",
  "web:confirm-page",
  "web:unsubscribe-page",
  "mail:one-click",
  "staff",
  "ses:bounce",
  "ses:complaint",
] as const;
export type ConsentSurface = (typeof CONSENT_SURFACES)[number];

export const CONSENT_TEXT_VERSION_IDS = ["newsletter-da-1"] as const;
export type ConsentTextVersionId = (typeof CONSENT_TEXT_VERSION_IDS)[number];

/** Everything a person was told when they were asked, in the Danish they read it in. */
export type ConsentTextVersion = {
  /** Shown under the signup form and repeated in the confirmation mail. */
  consentText: string;
  /** Follows the consent text on the form. */
  privacyLink: { label: string; path: string };
  /** The categories, one click away on the privacy page. */
  detailList: { intro: string; items: readonly string[]; closing: string };
  confirmationMail: {
    subject: string;
    preview: string;
    opening: string;
    /** Introduces the consent text, quoted. */
    consentLead: string;
    buttonLabel: string;
    closing: string;
  };
};

/**
 * A published version is proof of what people agreed to: never edit or remove one, add a new id.
 * `apps/api/tests/consent-text-versions.test.ts` fails on any change.
 */
export const CONSENT_TEXT_VERSIONS: Readonly<Record<ConsentTextVersionId, ConsentTextVersion>> = {
  "newsletter-da-1": {
    consentText:
      "Kommer til iPhone og Android. Når du skriver dig op, siger du ja til, at KitCollective må sende dig markedsføring pr. e-mail: besked når appen er klar og vores nyhedsbrev om appen, fodboldtrøjer og historier fra samlingerne, tips til din samling og tilbud på KitCollective Plus. For at give dig en bedre oplevelse registrerer vi, om du åbner vores mails og klikker på links, og kan se det for din e-mailadresse. Får du en konto, må indholdet tilpasses din samling og dine ønsker. Du kan altid trække dit samtykke tilbage.",
    privacyLink: { label: "Privatliv", path: "/privatliv" },
    detailList: {
      intro: "Nyhedsbrevet fra KitCollective kan handle om:",
      items: [
        "appen: lancering og nye funktioner",
        "fodboldtrøjer, klubber og historier fra samlingerne",
        "trøjer, andre samlere viser frem",
        "tips til at fotografere og holde orden i din samling",
        "KitCollective Plus: indhold, priser og tilbud",
      ],
      closing:
        "Vi sender kun om KitCollective, ikke reklamer for andre firmaer. Du skal være fyldt 13 år. Du kan altid melde fra.",
    },
    confirmationMail: {
      subject: "Bekræft din tilmelding til KitCollective",
      preview: "Ét tryk, så er du tilmeldt.",
      opening: "Nogen har skrevet denne e-mailadresse op til KitCollective.",
      consentLead: "Du siger ja til:",
      buttonLabel: "Bekræft tilmelding",
      closing:
        "Linket virker i 7 dage. Var det ikke dig, så gør ingenting. Så får du ingen mails fra os.",
    },
  },
};
