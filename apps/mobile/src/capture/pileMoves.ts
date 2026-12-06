/**
 * Ret bunker (board Bulk 5): tap a photo, then tap the pile it belongs to. Nothing is dragged.
 * Pure apart from the session store the state carries.
 */
import { MAX_USER_JERSEY_PHOTOS, type PhotoRole } from "@kit/domain";
import { markPath } from "@/catalog/side-mark";
import { copy } from "@/locales";
import { shortSeason } from "@/profile/profile-view-model";
import {
  addJerseyDraft,
  canAddPhotoToDraft,
  hasCatalogSide,
  type NewDraftDefaults,
  nextAvailableRole,
  withState,
} from "./captureSession";
import type {
  CaptureJerseyDraft,
  CaptureSessionPhoto,
  CaptureSessionState,
} from "./captureSessionTypes";
import { identityRunKey } from "./identityDraftQueue";

export type PileTarget = { kind: "jersey"; draftId: string } | { kind: "new" };

/** Every jersey with photos keeps a Forside: the first photo takes the place of one moved away. */
function keepFront(photos: CaptureSessionPhoto[]): CaptureSessionPhoto[] {
  if (photos.length === 0 || photos.some((photo) => photo.role === "front")) {
    return photos;
  }
  return photos.map((photo, index) => (index === 0 ? { ...photo, role: "front" } : photo));
}

/**
 * A jersey that has a club keeps what is known about it, and is not read again. One without
 * forgets the read, so Vision looks at its new set of photos.
 */
function afterMove(draft: CaptureJerseyDraft): CaptureJerseyDraft {
  const { identityRead, ...rest } = draft;
  if (!identityRead || !hasCatalogSide(draft)) {
    return rest;
  }
  return { ...rest, identityRead: { ...identityRead, key: identityRunKey(draft) } };
}

export function movePhoto(
  state: CaptureSessionState,
  uri: string,
  target: PileTarget,
  defaults?: NewDraftDefaults,
): CaptureSessionState {
  const source = state.drafts.find((draft) => draft.photos.some((photo) => photo.uri === uri));
  const loose = state.unboundUris.includes(uri);
  if (!source && !loose) {
    return state;
  }

  let next = state;
  let targetId = target.kind === "jersey" ? target.draftId : null;
  if (target.kind === "jersey") {
    const into = state.drafts.find((draft) => draft.id === target.draftId);
    if (!into || into.id === source?.id || !canAddPhotoToDraft(into)) {
      return state;
    }
  } else {
    const empty = state.drafts.find((draft) => draft.photos.length === 0);
    if (!empty) {
      next = addJerseyDraft(state, defaults);
    }
    targetId = empty?.id ?? next.activeDraftId;
  }

  const photo: CaptureSessionPhoto = source?.photos.find((entry) => entry.uri === uri) ?? {
    photoId: state.photoIdByUri?.[uri],
    uri,
    role: null,
    source: "gallery",
  };

  const drafts = next.drafts
    .map((draft) => {
      if (draft.id === source?.id) {
        const photos = keepFront(draft.photos.filter((entry) => entry.uri !== uri));
        return afterMove({ ...draft, photos });
      }
      if (draft.id === targetId) {
        const role: PhotoRole = nextAvailableRole(draft) ?? "other";
        return afterMove({ ...draft, photos: [...draft.photos, { ...photo, role }] });
      }
      return draft;
    })
    .filter((draft) => draft.id !== source?.id || draft.photos.length > 0);

  return withState(next, {
    ...next,
    drafts,
    unboundUris: next.unboundUris.filter((entry) => entry !== uri),
    activeDraftId: drafts.some((draft) => draft.id === state.activeDraftId)
      ? state.activeDraftId
      : (drafts[0]?.id ?? ""),
  });
}

/** Fortryd: the piles as they were before the last move. */
export function restorePiles(
  state: CaptureSessionState,
  before: CaptureSessionState,
): CaptureSessionState {
  return withState(state, {
    ...state,
    drafts: before.drafts,
    unboundUris: before.unboundUris,
    activeDraftId: before.activeDraftId,
  });
}

/** Færdig: the Collector has looked at the piles, so none of them is in doubt any more. */
export function finishPiles(state: CaptureSessionState): CaptureSessionState {
  return withState(state, {
    ...state,
    drafts: state.drafts.map(({ needsCheck: _checked, ...draft }) => draft),
  });
}

export type Pile = {
  /** Null for the photos without a jersey. */
  draftId: string | null;
  title: string;
  crestName: string | null;
  /** Where the side's mark is served; null without a side. */
  crestPath: string | null;
  photos: Array<{ uri: string; label: string; selected: boolean }>;
  /** The pill on the pile Vision was unsure it grouped right. */
  pill: string | null;
  /** The chosen photo can be moved here. */
  canTake: boolean;
  trailing: string;
};

export function pilesView(
  state: CaptureSessionState,
  { selectedUri }: { selectedUri: string | null },
): Pile[] {
  const pile = (
    draftId: string | null,
    title: string,
    crestName: string | null,
    crestPath: string | null,
    uris: string[],
    doubtful = false,
  ): Pile => {
    const holds = selectedUri !== null && uris.includes(selectedUri);
    const full = draftId !== null && uris.length >= MAX_USER_JERSEY_PHOTOS;
    const waiting = selectedUri !== null && !holds && draftId !== null;
    return {
      draftId,
      title,
      crestName,
      crestPath,
      photos: uris.map((uri, index) => ({
        uri,
        label: copy.capture.piles.photoLabel(index + 1, title),
        selected: uri === selectedUri,
      })),
      pill: doubtful ? copy.capture.bulk.pill.piles : null,
      canTake: waiting && !full,
      trailing: waiting
        ? full
          ? copy.capture.unassigned.full
          : copy.capture.piles.moveHere
        : copy.capture.common.photoCount(uris.length),
    };
  };

  const jerseys = state.drafts
    .filter((draft) => draft.photos.length > 0)
    .map((draft, index) => {
      const side = draft.clubLabel ?? draft.nationalTeamLabel;
      const season = draft.seasonLabel ? shortSeason(draft.seasonLabel) : null;
      const title = side
        ? [side, season].filter(Boolean).join(" ")
        : copy.capture.common.jerseyNumber(index + 1);
      const uris = draft.photos.map((photo) => photo.uri);
      return pile(draft.id, title, side, markPath(draft), uris, draft.needsCheck);
    });

  return state.unboundUris.length > 0
    ? [...jerseys, pile(null, copy.capture.unassigned.title, null, null, state.unboundUris)]
    : jerseys;
}
