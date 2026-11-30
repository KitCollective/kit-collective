import type { CollectionJersey } from "@kit/api-contract";
import {
  type DetailPhotoRole,
  JERSEY_SIZE_LABELS_DA,
  KIT_TYPE_LABELS_DA,
  MAX_USER_JERSEY_PHOTOS,
} from "@kit/domain";
import { CONDITION_OF_TEN, CONDITION_TITLE, conditionSpoken } from "./condition-copy";

/**
 * View logic for the own UserJersey page (docs/design-system.md, Revision 2026-11-28).
 * Pure: no React, no react-native. The screen only renders what this module decides.
 * `PlayerRowView` and `FactRowView` are what the foreign jersey page still renders.
 */

export type BidRowTarget =
  | { kind: "thread"; conversationId: string }
  | { kind: "inbox"; jerseyId: string };

export type BidRowView = {
  text: string;
  /** The underlined word that says what a tap does. */
  actionLabel: string;
  target: BidRowTarget;
  accessibilityLabel: string;
  accessibilityHint: string;
};

export type PlayerRowView =
  | {
      kind: "player";
      name: string;
      /** Shirt number; null when the jersey has a player but no number. */
      number: number | null;
      caption: string;
      accessibilityLabel: string;
      /** Set on the own detail, where the row opens the picker; the foreign detail has none. */
      accessibilityHint?: string;
    }
  | { kind: "add"; title: string; accessibilityLabel: string; accessibilityHint?: string };

export type FactRowView = {
  key: "type" | "size" | "condition" | "badge";
  label: string;
  value: string;
  /** An unset optional fact reads Tilføj in content.muted. */
  muted: boolean;
  accessibilityLabel: string;
  /** Set on the own detail, where the row opens a sheet; the foreign detail has none. */
  accessibilityHint?: string;
};

/** A part of the page that changes one fact: what it says and what a tap does. */
export type TargetView = {
  accessibilityLabel: string;
  accessibilityHint: string;
};

export type HeaderDetailView = TargetView & { key: "type" | "player"; text: string };

export type JerseyHeaderView = {
  /** The club or national team. */
  title: string;
  season: string;
  /** The mark of that side; null when the API has none for a Collector. */
  markUrl: string | null;
  club: TargetView;
  seasonTarget: TargetView;
  /** The line under the title: type, then the player on the back. */
  details: HeaderDetailView[];
};

export type FactView = {
  key: "size" | "condition" | "league" | "badge";
  /** How the value is set: large print, a mark, words, or an action for a missing fact. */
  kind: "print" | "mark" | "text" | "add";
  value: string;
  caption: string;
  accessibilityLabel: string;
  /** Absent on a fact that cannot be changed here. */
  accessibilityHint?: string;
};

export type StripPhotoView = { id: string; photoUrl: string; accessibilityLabel: string };

export type StoryView = TargetView & { text: string };

/** The signature close-up of a signed jersey, shown large above the facts. */
export type SignatureView = StripPhotoView & { caption: string };

export type OfferRowView = { title: string; value: string };

export type SettingRowView = {
  label: string;
  helper: string;
  checked: boolean;
  disabled: boolean;
};

export type JerseySettingsView = {
  bidding: SettingRowView;
  private: SettingRowView;
};

export type JerseyDetailView = {
  /** Club and season, for the header that stays when the photo has scrolled away. */
  pageTitle: string;
  header: JerseyHeaderView;
  bidRow: BidRowView | null;
  /** Offered only while the jersey has no player. */
  addPlayer: { title: string; value: string } | null;
  facts: FactView[];
  /** The Collector's story, or null while there is none. */
  story: StoryView | null;
  /** Offered only while the jersey has no story. */
  addStory: OfferRowView | null;
  signature: SignatureView | null;
  /** Offered only on a signed jersey without a signature close-up. */
  addSignature: OfferRowView | null;
  /** Every photo after the first, except the one shown as the signature. */
  stripPhotos: StripPhotoView[];
};

export type JerseyDeleteConfirmCopy = {
  title: string;
  jerseyTitle: string;
  jerseyMeta: string;
  consequence: string;
  confirmLabel: string;
  keepLabel: string;
};

const ADD_LABEL = "Tilføj";
const PLAYER_CAPTION = "Spiller på ryggen";
export const SIGNED_LABEL = "Signeret";
export const STORY_LABEL = "Historie";

export function jerseyTitle(jersey: CollectionJersey): string {
  return jersey.clubLabel ?? jersey.nationalTeamLabel ?? "";
}

function bidRowFor(
  jersey: CollectionJersey,
  formatTime: (iso: string) => string,
): BidRowView | null {
  const count = jersey.unansweredBidCount ?? 0;
  if (count <= 0) {
    return null;
  }

  const conversationId = jersey.unansweredBidConversationId ?? null;
  const target: BidRowTarget = conversationId
    ? { kind: "thread", conversationId }
    : { kind: "inbox", jerseyId: jersey.id };
  const text = `${count} bud venter på svar`;
  const time = jersey.unansweredBidLatestAt ? formatTime(jersey.unansweredBidLatestAt) : null;

  return {
    text,
    actionLabel: "Se bud",
    target,
    accessibilityLabel: time ? `${text}, seneste ${time}` : text,
    accessibilityHint: conversationId ? "Åbner samtalen" : "Åbner Indbakke for denne trøje",
  };
}

function playerDetail(jersey: CollectionJersey): HeaderDetailView | null {
  const name = jersey.playerLabel;
  if (!name) {
    return null;
  }

  const number = jersey.playerNumber ? Number.parseInt(jersey.playerNumber, 10) : Number.NaN;
  const hasNumber = Number.isFinite(number);
  return {
    key: "player",
    text: hasNumber ? `${name} ${number}` : name,
    accessibilityLabel: hasNumber
      ? `${PLAYER_CAPTION}, ${name}, nummer ${number}`
      : `${PLAYER_CAPTION}, ${name}`,
    accessibilityHint: "Ændrer spiller",
  };
}

function headerFor(jersey: CollectionJersey): JerseyHeaderView {
  const title = jerseyTitle(jersey);
  const type = KIT_TYPE_LABELS_DA[jersey.type];
  const player = playerDetail(jersey);
  return {
    title,
    season: jersey.seasonLabel,
    markUrl: jersey.markUrl ?? null,
    club: { accessibilityLabel: `Klub, ${title}`, accessibilityHint: "Ændrer klub" },
    seasonTarget: {
      accessibilityLabel: `Sæson, ${jersey.seasonLabel}`,
      accessibilityHint: "Ændrer sæson",
    },
    details: [
      {
        key: "type",
        text: type,
        accessibilityLabel: `Type, ${type}`,
        accessibilityHint: "Ændrer type",
      },
      ...(player ? [player] : []),
    ],
  };
}

function editableFact(
  key: "size" | "badge",
  kind: FactView["kind"],
  caption: string,
  value: string,
): FactView {
  return {
    key,
    kind,
    value,
    caption,
    accessibilityLabel: `${caption}, ${value}`,
    accessibilityHint: `Ændrer ${caption.toLowerCase()}`,
  };
}

function factsFor(jersey: CollectionJersey): FactView[] {
  const badges = (jersey.patches ?? []).map((patch) => patch.label).join(", ");
  const league = jersey.leagueLabel;
  return [
    editableFact("size", "print", "Størrelse", JERSEY_SIZE_LABELS_DA[jersey.size]),
    {
      key: "condition",
      kind: "print",
      value: String(jersey.condition),
      caption: CONDITION_OF_TEN,
      accessibilityLabel: `${CONDITION_TITLE}, ${conditionSpoken(jersey.condition)}`,
      accessibilityHint: `Ændrer ${CONDITION_TITLE.toLowerCase()}`,
    },
    ...(league
      ? [
          {
            key: "league" as const,
            kind: "mark" as const,
            value: league,
            caption: league,
            accessibilityLabel: `Liga, ${league}`,
          },
        ]
      : []),
    badges
      ? editableFact("badge", "text", "Badge", badges)
      : editableFact("badge", "add", "Badge", ADD_LABEL),
  ];
}

const CLOSE_UP_SUBJECTS: Record<DetailPhotoRole, string> = {
  signature: "signaturen",
  neck_label: "nakkemærket",
  badge: "badget",
};

function isDetailRole(role: string): role is DetailPhotoRole {
  return role in CLOSE_UP_SUBJECTS;
}

function closeUpTitle(role: DetailPhotoRole): string {
  return `Nærbillede af ${CLOSE_UP_SUBJECTS[role]}`;
}

function signatureFor(jersey: CollectionJersey): SignatureView | null {
  const photo = jersey.signed ? jersey.photos.find((item) => item.role === "signature") : null;
  if (!photo) {
    return null;
  }
  return {
    id: photo.id,
    photoUrl: photo.photoUrl,
    caption: SIGNED_LABEL,
    accessibilityLabel: `${jerseyTitle(jersey)}, ${closeUpTitle("signature").toLowerCase()}`,
  };
}

function stripPhotosFor(jersey: CollectionJersey, shownLargeId: string | null): StripPhotoView[] {
  const title = jerseyTitle(jersey);
  const total = jersey.photos.length;
  return jersey.photos.flatMap((photo, index) => {
    if (index === 0 || photo.id === shownLargeId) {
      return [];
    }
    const subject = isDetailRole(photo.role) ? `${closeUpTitle(photo.role).toLowerCase()}, ` : "";
    return [
      {
        id: photo.id,
        photoUrl: photo.photoUrl,
        accessibilityLabel: `${title}, ${subject}foto ${index + 1} af ${total}`,
      },
    ];
  });
}

function storyFor(jersey: CollectionJersey): StoryView | null {
  if (!jersey.notes) {
    return null;
  }
  return {
    text: `”${jersey.notes}”`,
    accessibilityLabel: `${STORY_LABEL}, ${jersey.notes}`,
    accessibilityHint: "Ændrer historien",
  };
}

export function buildJerseyDetailView(input: {
  jersey: CollectionJersey;
  formatTime: (iso: string) => string;
}): JerseyDetailView {
  const { jersey, formatTime } = input;
  const signature = signatureFor(jersey);
  const story = storyFor(jersey);
  return {
    pageTitle: `${jerseyTitle(jersey)} ${jersey.seasonLabel}`,
    header: headerFor(jersey),
    bidRow: bidRowFor(jersey, formatTime),
    addPlayer: jersey.playerLabel ? null : { title: PLAYER_CAPTION, value: ADD_LABEL },
    facts: factsFor(jersey),
    story,
    addStory: story ? null : { title: STORY_LABEL, value: ADD_LABEL },
    signature,
    addSignature:
      jersey.signed && !signature && canAddJerseyPhoto(jersey.photos.length)
        ? { title: closeUpTitle("signature"), value: ADD_LABEL }
        : null,
    stripPhotos: stripPhotosFor(jersey, signature?.id ?? null),
  };
}

const BIDDING_HELPER = "Andre kan finde trøjen under Søg";
const BIDDING_HELPER_PRIVATE = "Slået fra, fordi trøjen er privat";
const PRIVATE_HELPER = "Kun du kan se den";

export const JERSEY_BIDDING_ON_MESSAGE = "Trøjen er åben for bud";

/** The system error board's shape, worded for one jersey (copy is provisional: not drawn). */
export const JERSEY_LOAD_ERROR = {
  title: "Vi kan ikke hente trøjen",
  body: "Den er der stadig. Prøv igen om lidt.",
  retry: "Prøv igen",
};

/** Privat on turns bids off and disables the bidding switch; the helper says why. */
export function jerseySettingsView(input: {
  biddingEnabled: boolean;
  isPrivate: boolean;
  savingBidding: boolean;
  savingPrivate: boolean;
}): JerseySettingsView {
  return {
    bidding: {
      label: "Åben for bud",
      helper: input.isPrivate ? BIDDING_HELPER_PRIVATE : BIDDING_HELPER,
      checked: input.biddingEnabled && !input.isPrivate,
      disabled: input.savingBidding || input.isPrivate,
    },
    private: {
      label: "Privat",
      helper: PRIVATE_HELPER,
      checked: input.isPrivate,
      disabled: input.savingPrivate,
    },
  };
}

/**
 * Delete confirmation. CONTEXT.md -> Conversation: deleting a UserJersey does not delete the
 * Conversation; pending Buds are declined and the threads stay (KIT-295). The copy never says
 * conversations or bids are deleted.
 */
export function jerseyDeleteConfirmCopy(jersey: CollectionJersey): JerseyDeleteConfirmCopy {
  return {
    title: "Slet trøjen?",
    jerseyTitle: jerseyTitle(jersey),
    jerseyMeta: `${jersey.seasonLabel}, ${KIT_TYPE_LABELS_DA[jersey.type].toLowerCase()}`,
    consequence:
      "Trøjen og dens fotos fjernes fra din samling. Åbne bud på den afvises, men samtalerne bliver liggende i din Indbakke.",
    confirmLabel: "Slet trøjen",
    keepLabel: "Behold",
  };
}

/** The count pill on the foreign jersey's photo pager. */
export function jerseyPhotoCountLabel(index: number, total: number): string {
  return `${index + 1}/${total}`;
}

/** More offers a new photo until the jersey holds the most photos it may. */
export function canAddJerseyPhoto(photoCount: number): boolean {
  return photoCount < MAX_USER_JERSEY_PHOTOS;
}

export const JERSEY_PHOTO_ADD_ERROR = "Fotoet kunne ikke tilføjes. Prøv igen.";

/** The updated jersey takes the place of the one with the same id; order is kept. */
export function replaceJerseyInList(
  list: readonly CollectionJersey[],
  updated: CollectionJersey,
): CollectionJersey[] {
  return list.map((item) => (item.id === updated.id ? updated : item));
}

export type PhotoChoice = { role: "other" | DetailPhotoRole; title: string };

/** What More can add a photo of. The signature is offered once the jersey is marked signed. */
export function jerseyPhotoChoices(signed: boolean): PhotoChoice[] {
  const details: DetailPhotoRole[] = signed
    ? ["signature", "neck_label", "badge"]
    : ["neck_label", "badge"];
  return [
    { role: "other", title: "Tilføj foto" },
    ...details.map((role) => ({ role, title: closeUpTitle(role) })),
  ];
}

/** Whether what is typed differs from the saved story. */
export function isNewStory(saved: string | null | undefined, typed: string): boolean {
  return typed.trim() !== (saved ?? "");
}
