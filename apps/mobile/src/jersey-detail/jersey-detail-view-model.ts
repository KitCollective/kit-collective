import {
  type CollectionJersey,
  JERSEY_VISIBILITIES,
  type JerseyVisibility,
  jerseyVisibilityFromColumns,
} from "@kit/api-contract";
import { type DetailPhotoRole, MAX_USER_JERSEY_PHOTOS } from "@kit/domain";
import { leagueMarkPath } from "@/catalog/side-mark";
import { copy } from "@/locales";
import { conditionSpoken } from "./condition";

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
  /** The mark of a `mark` fact (the league's), see `leagueMarkPath`. */
  markPath?: string | null;
};

export type StripPhotoView = { id: string; photoUrl: string; accessibilityLabel: string };

export type StoryView = TargetView & { text: string };

/** The signature close-up of a signed jersey, shown large above the facts. */
export type SignatureView = StripPhotoView & { caption: string };

export type OfferRowView = { title: string; value: string };

export type VisibilityControlView = {
  /** What is being chosen, for screen readers. */
  label: string;
  value: JerseyVisibility;
  options: { value: JerseyVisibility; label: string; accessibilityLabel: string; testID: string }[];
  /** The one line under the control, for the chosen step. */
  line: string;
};

export type JerseyDetailView = {
  /** Set when Staff hid the jersey from other Collectors (ADR-0074). */
  hiddenNotice: { title: string; message: string } | null;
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
  const text = copy.jerseyDetail.bidRow.text(count);
  const time = jersey.unansweredBidLatestAt ? formatTime(jersey.unansweredBidLatestAt) : null;

  return {
    text,
    actionLabel: copy.jerseyDetail.bidRow.action,
    target,
    accessibilityLabel: time ? copy.jerseyDetail.bidRow.labelWithTime(text, time) : text,
    accessibilityHint: conversationId
      ? copy.jerseyDetail.bidRow.threadHint
      : copy.jerseyDetail.bidRow.inboxHint,
  };
}

function playerDetail(jersey: CollectionJersey): HeaderDetailView | null {
  const name = jersey.playerLabel;
  if (!name) {
    return null;
  }

  const number = jersey.playerNumber ? Number.parseInt(jersey.playerNumber, 10) : Number.NaN;
  const hasNumber = Number.isFinite(number);
  const caption = copy.jerseyDetail.player.caption;
  return {
    key: "player",
    text: hasNumber ? `${name} ${number}` : name,
    accessibilityLabel: hasNumber
      ? copy.jerseyDetail.player.withNumber(caption, name, number)
      : `${caption}, ${name}`,
    accessibilityHint: copy.jerseyDetail.player.changeHint,
  };
}

function headerFor(jersey: CollectionJersey): JerseyHeaderView {
  const title = jerseyTitle(jersey);
  const type = copy.labels.kitType[jersey.type];
  const player = playerDetail(jersey);
  return {
    title,
    season: jersey.seasonLabel,
    markUrl: jersey.markUrl ?? null,
    club: {
      accessibilityLabel: copy.jerseyDetail.header.club(title),
      accessibilityHint: copy.jerseyDetail.header.changeClubHint,
    },
    seasonTarget: {
      accessibilityLabel: copy.jerseyDetail.header.season(jersey.seasonLabel),
      accessibilityHint: copy.jerseyDetail.header.changeSeasonHint,
    },
    details: [
      {
        key: "type",
        text: type,
        accessibilityLabel: copy.jerseyDetail.header.type(type),
        accessibilityHint: copy.jerseyDetail.header.changeTypeHint,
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
    accessibilityHint: copy.jerseyDetail.facts.changeHint(caption.toLowerCase()),
  };
}

function factsFor(jersey: CollectionJersey): FactView[] {
  const badges = (jersey.patches ?? []).map((patch) => patch.label).join(", ");
  const league = jersey.leagueLabel;
  return [
    editableFact("size", "print", copy.jerseyDetail.facts.size, copy.labels.size[jersey.size]),
    {
      key: "condition",
      kind: "print",
      value: String(jersey.condition),
      caption: copy.jerseyDetail.condition.ofTen,
      accessibilityLabel: `${copy.jerseyDetail.condition.title}, ${conditionSpoken(jersey.condition)}`,
      accessibilityHint: copy.jerseyDetail.facts.changeHint(
        copy.jerseyDetail.condition.title.toLowerCase(),
      ),
    },
    ...(league
      ? [
          {
            key: "league" as const,
            kind: "mark" as const,
            value: league,
            caption: league,
            accessibilityLabel: copy.jerseyDetail.facts.league(league),
            markPath: leagueMarkPath(jersey.leagueId),
          },
        ]
      : []),
    badges
      ? editableFact("badge", "text", copy.jerseyDetail.facts.badge, badges)
      : editableFact("badge", "add", copy.jerseyDetail.facts.badge, copy.jerseyDetail.add),
  ];
}

function isDetailRole(role: string): role is DetailPhotoRole {
  return role in copy.jerseyDetail.closeUp.subjects;
}

function closeUpTitle(role: DetailPhotoRole): string {
  return copy.jerseyDetail.closeUp.title(copy.jerseyDetail.closeUp.subjects[role]);
}

function signatureFor(jersey: CollectionJersey): SignatureView | null {
  const photo = jersey.signed ? jersey.photos.find((item) => item.role === "signature") : null;
  if (!photo) {
    return null;
  }
  return {
    id: photo.id,
    photoUrl: photo.photoUrl,
    caption: copy.jerseyDetail.signed,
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
    const closeUp = isDetailRole(photo.role) ? closeUpTitle(photo.role).toLowerCase() : null;
    return [
      {
        id: photo.id,
        photoUrl: photo.photoUrl,
        accessibilityLabel: copy.jerseyDetail.photoLabel(title, closeUp, index + 1, total),
      },
    ];
  });
}

function storyFor(jersey: CollectionJersey): StoryView | null {
  if (!jersey.notes) {
    return null;
  }
  return {
    text: copy.jerseyDetail.story.quoted(jersey.notes),
    accessibilityLabel: `${copy.jerseyDetail.story.title}, ${jersey.notes}`,
    accessibilityHint: copy.jerseyDetail.story.changeHint,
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
    hiddenNotice: jersey.hiddenByStaff
      ? {
          title: copy.jerseyDetail.hiddenByStaff.title,
          message: copy.jerseyDetail.hiddenByStaff.message,
        }
      : null,
    pageTitle: `${jerseyTitle(jersey)} ${jersey.seasonLabel}`,
    header: headerFor(jersey),
    bidRow: bidRowFor(jersey, formatTime),
    addPlayer: jersey.playerLabel
      ? null
      : { title: copy.jerseyDetail.player.caption, value: copy.jerseyDetail.add },
    facts: factsFor(jersey),
    story,
    addStory: story ? null : { title: copy.jerseyDetail.story.title, value: copy.jerseyDetail.add },
    signature,
    addSignature:
      jersey.signed && !signature && canAddJerseyPhoto(jersey.photos.length)
        ? { title: closeUpTitle("signature"), value: copy.jerseyDetail.add }
        : null,
    stripPhotos: stripPhotosFor(jersey, signature?.id ?? null),
  };
}

/** The step a jersey has, read from its two stored columns when the API did not name it. */
export function jerseyVisibilityOf(
  jersey: Pick<CollectionJersey, "private" | "biddingEnabled" | "visibility">,
): JerseyVisibility {
  return jersey.visibility ?? jerseyVisibilityFromColumns(jersey);
}

/** Jersey visibility as one control: three steps, exactly one chosen, one line for it. */
export function jerseyVisibilityView(value: JerseyVisibility): VisibilityControlView {
  const text = copy.jerseyDetail.visibility;
  return {
    label: text.label,
    value,
    options: JERSEY_VISIBILITIES.map((step) => ({
      value: step,
      label: text.steps[step],
      accessibilityLabel: text.stepLabel(text.steps[step]),
      testID: `jersey-detail-visibility-${step}`,
    })),
    line: text.lines[value],
  };
}

/**
 * Delete confirmation. CONTEXT.md -> Conversation: deleting a UserJersey does not delete the
 * Conversation; pending Buds are declined and the threads stay (KIT-295). The copy never says
 * conversations or bids are deleted.
 */
export function jerseyDeleteConfirmCopy(jersey: CollectionJersey): JerseyDeleteConfirmCopy {
  return {
    title: copy.jerseyDetail.deleteConfirm.title,
    jerseyTitle: jerseyTitle(jersey),
    jerseyMeta: `${jersey.seasonLabel}, ${copy.labels.kitType[jersey.type].toLowerCase()}`,
    consequence: copy.jerseyDetail.deleteConfirm.consequence,
    confirmLabel: copy.jerseyDetail.deleteConfirm.confirm,
    keepLabel: copy.jerseyDetail.deleteConfirm.keep,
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
    { role: "other", title: copy.jerseyDetail.addPhoto },
    ...details.map((role) => ({ role, title: closeUpTitle(role) })),
  ];
}

/** Whether what is typed differs from the saved story. */
export function isNewStory(saved: string | null | undefined, typed: string): boolean {
  return typed.trim() !== (saved ?? "");
}
