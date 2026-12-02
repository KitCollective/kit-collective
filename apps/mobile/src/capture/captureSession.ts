import { VISION_CONFIDENCE_PRESELECT, VISION_CONFIDENCE_SUGGEST } from "@kit/api-contract";
import type { JerseyCondition, JerseySize, KitType, PhotoRole, PhotoSource } from "@kit/domain";
import { MAX_USER_JERSEY_PHOTOS, UNIVERSAL_PHOTO_ROLES } from "@kit/domain";
import type {
  CaptureBranch,
  CaptureJerseyDraft,
  CaptureSavedDraft,
  CaptureSessionPhoto,
  CaptureSessionState,
  CaptureSessionStore,
} from "./captureSessionTypes";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Grouping Vision rejects non-UUID photo/session ids — never emit `capture-…`. */
export function createCaptureSessionId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }

  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  const version = bytes[6] ?? 0;
  const variant = bytes[8] ?? 0;
  bytes[6] = (version & 0x0f) | 0x40;
  bytes[8] = (variant & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function isUuid(value: string): boolean {
  return UUID_V4.test(value);
}

export type { CaptureBranch, CaptureJerseyDraft, CaptureSessionState, CaptureSessionStore };

/** One shirt is front/back plus one extra. Four or more start unbound so grouping can split jerseys. */
const SINGLE_BRANCH_MAX_PHOTOS = 3;

export function branchFromPhotoCount(count: number): CaptureBranch {
  return count > SINGLE_BRANCH_MAX_PHOTOS ? "bulk" : "single";
}

export function canAddPhotoToDraft(draft: CaptureJerseyDraft): boolean {
  return draft.photos.length < MAX_USER_JERSEY_PHOTOS;
}

export function canSave(draft: CaptureJerseyDraft): boolean {
  if (draft.photos.length === 0) {
    return false;
  }
  if (!hasCatalogSide(draft) || !draft.seasonId) {
    return false;
  }
  if (!draft.kitTypeSelected || !draft.sizeSelected || !draft.conditionSelected) {
    return false;
  }
  return draft.kitType !== null && draft.size !== null && draft.condition !== null;
}

export function photoUriForRole(draft: CaptureJerseyDraft, role: PhotoRole): string | null {
  const photo = draft.photos.find((entry) => entry.role === role);
  return photo?.uri ?? null;
}

export function getDraft(state: CaptureSessionState, draftId: string): CaptureJerseyDraft {
  const draft = state.drafts.find((entry) => entry.id === draftId);
  if (!draft) {
    throw new Error("Draft not found");
  }
  return draft;
}

export function getActiveDraft(state: CaptureSessionState): CaptureJerseyDraft {
  return getDraft(state, state.activeDraftId);
}

/** Last saved size, pre-selected on a new draft. Condition is never a default. */
export type NewDraftDefaults = { defaultSize?: JerseySize | null };

function createEmptyDraft(id: string, defaults?: NewDraftDefaults): CaptureJerseyDraft {
  const defaultSize = defaults?.defaultSize ?? null;
  return {
    id,
    clubId: null,
    clubLabel: null,
    nationalTeamId: null,
    nationalTeamLabel: null,
    seasonId: null,
    seasonLabel: null,
    kitType: null,
    size: defaultSize,
    condition: null,
    kitTypeSelected: false,
    sizeSelected: defaultSize !== null,
    conditionSelected: false,
    notes: "",
    playerName: "",
    playerId: null,
    playerNumber: "",
    badgeEnabled: false,
    badgeId: null,
    badgeLabel: null,
    photos: [],
  };
}

function createPhotoId(): string {
  return createCaptureSessionId();
}

function photoIdForUri(state: CaptureSessionState, uri: string): string {
  if (!state.photoIdByUri) {
    state.photoIdByUri = photoIdsForUris(state.orderedUris);
  }
  if (!state.photoIdByUri[uri]) {
    state.photoIdByUri[uri] = createPhotoId();
  }
  return state.photoIdByUri[uri];
}

function photoIdsForUris(uris: string[]): Record<string, string> {
  return Object.fromEntries(uris.map((uri) => [uri, createPhotoId()]));
}

/** Persist missing photoIds so grouping can POST UUID keys, not empty strings. */
export function ensureSessionPhotoIds(state: CaptureSessionState): CaptureSessionState {
  const photoIdByUri = { ...(state.photoIdByUri ?? {}) };
  let changed = false;
  const uris = new Set([...state.orderedUris, ...state.unboundUris]);
  for (const uri of uris) {
    if (!photoIdByUri[uri] || !isUuid(photoIdByUri[uri]!)) {
      photoIdByUri[uri] = createPhotoId();
      changed = true;
    }
  }
  if (!changed) {
    return state;
  }
  return withState(state, { ...state, photoIdByUri });
}

function withPhotoId(
  uri: string,
  role: PhotoRole | null,
  source: PhotoSource,
  photoId?: string,
): CaptureSessionPhoto {
  return { photoId: photoId ?? createPhotoId(), uri, role, source };
}

export function assignPhotosFillOrder(uris: string[], source: PhotoSource): CaptureSessionPhoto[] {
  const capped = uris.slice(0, MAX_USER_JERSEY_PHOTOS);
  return capped.map((uri, index) => {
    const role: PhotoRole =
      index < UNIVERSAL_PHOTO_ROLES.length ? UNIVERSAL_PHOTO_ROLES[index]! : "other";
    return withPhotoId(uri, role, source);
  });
}

/** Assign roles in picker order while preserving each photo's source. */
export function assignPhotosFillOrderPreservingSource(
  photos: CaptureSessionPhoto[],
): CaptureSessionPhoto[] {
  const capped = photos.slice(0, MAX_USER_JERSEY_PHOTOS);
  return capped.map((photo, index) => {
    const role: PhotoRole =
      index < UNIVERSAL_PHOTO_ROLES.length ? UNIVERSAL_PHOTO_ROLES[index]! : "other";
    return withPhotoId(photo.uri, role, photo.source, photo.photoId);
  });
}

function assignSingleRoles(uris: string[], source: PhotoSource): CaptureSessionPhoto[] {
  return assignPhotosFillOrder(uris, source);
}

function persist(state: CaptureSessionState): void {
  state.store?.save(state);
}

export function withState(
  state: CaptureSessionState,
  next: CaptureSessionState,
): CaptureSessionState {
  const persisted = { ...next, store: state.store };
  persist(persisted);
  return persisted;
}

export function updateDraft(
  state: CaptureSessionState,
  draftId: string,
  updater: (draft: CaptureJerseyDraft) => CaptureJerseyDraft,
): CaptureSessionState {
  return withState(state, {
    ...state,
    drafts: state.drafts.map((draft) => (draft.id === draftId ? updater(draft) : draft)),
  });
}

export function createCaptureSession(
  orderedUris: string[],
  options?: NewDraftDefaults & {
    store?: CaptureSessionStore;
    sessionId?: string;
    photoSource?: PhotoSource;
  },
): CaptureSessionState {
  const branch = branchFromPhotoCount(orderedUris.length);
  const draftId = createCaptureSessionId();
  const sessionId = options?.sessionId ?? createCaptureSessionId();
  const photoSource = options?.photoSource ?? "gallery";

  const draft =
    branch === "single"
      ? {
          ...createEmptyDraft(draftId, options),
          photos: assignSingleRoles(orderedUris, photoSource),
        }
      : createEmptyDraft(draftId, options);

  const state: CaptureSessionState = {
    sessionId,
    branch,
    orderedUris: [...orderedUris],
    unboundUris: branch === "bulk" ? [...orderedUris] : [],
    photoIdByUri: photoIdsForUris(orderedUris),
    drafts: [draft],
    activeDraftId: draftId,
    store: options?.store,
  };

  persist(state);
  return state;
}

export function createCaptureSessionFromPhotos(
  photos: CaptureSessionPhoto[],
  options?: NewDraftDefaults & { store?: CaptureSessionStore; sessionId?: string },
): CaptureSessionState {
  const orderedUris = photos.map((photo) => photo.uri);
  const branch = branchFromPhotoCount(orderedUris.length);
  const draftId = createCaptureSessionId();
  const sessionId = options?.sessionId ?? createCaptureSessionId();

  const draft =
    branch === "single"
      ? {
          ...createEmptyDraft(draftId, options),
          photos: [...photos],
        }
      : createEmptyDraft(draftId, options);

  const state: CaptureSessionState = {
    sessionId,
    branch,
    orderedUris: [...orderedUris],
    unboundUris: branch === "bulk" ? [...orderedUris] : [],
    photoIdByUri: Object.fromEntries(
      photos.map((photo) => [photo.uri, photo.photoId ?? createPhotoId()]),
    ),
    drafts: [draft],
    activeDraftId: draftId,
    store: options?.store,
  };

  persist(state);
  return state;
}

export function bindPhoto(
  state: CaptureSessionState,
  uri: string,
  draftId: string,
  role?: PhotoRole,
  source: PhotoSource = "gallery",
): CaptureSessionState {
  if (!state.unboundUris.includes(uri)) {
    throw new Error("Photo is not unbound");
  }

  const nextUnbound = state.unboundUris.filter((entry) => entry !== uri);
  const photoId = photoIdForUri(state, uri);
  return updateDraft({ ...state, unboundUris: nextUnbound }, draftId, (draft) => {
    const photos =
      role === undefined
        ? [...draft.photos, withPhotoId(uri, null, source, photoId)]
        : [
            // Andet holds many photos: binding one must not replace the ones already there.
            ...draft.photos.filter((photo) => role === "other" || photo.role !== role),
            withPhotoId(uri, role, source, photoId),
          ];
    return { ...draft, photos };
  });
}

export function discardUnboundPhoto(state: CaptureSessionState, uri: string): CaptureSessionState {
  if (!state.unboundUris.includes(uri)) {
    throw new Error("Photo is not unbound");
  }

  return withState(state, {
    ...state,
    orderedUris: state.orderedUris.filter((entry) => entry !== uri),
    unboundUris: state.unboundUris.filter((entry) => entry !== uri),
  });
}

export function appendUnboundPhotos(
  state: CaptureSessionState,
  uris: string[],
): CaptureSessionState {
  const nextUris = uris.filter(
    (uri) => !state.orderedUris.includes(uri) && !state.unboundUris.includes(uri),
  );
  if (nextUris.length === 0) {
    return state;
  }

  const orderedUris = [...state.orderedUris, ...nextUris];
  return withState(state, {
    ...state,
    branch: branchFromPhotoCount(orderedUris.length) === "bulk" ? "bulk" : state.branch,
    orderedUris,
    unboundUris: [...state.unboundUris, ...nextUris],
    photoIdByUri: {
      ...state.photoIdByUri,
      ...photoIdsForUris(nextUris),
    },
  });
}

export function unbindPhoto(state: CaptureSessionState, uri: string): CaptureSessionState {
  const owningDraft = state.drafts.find((draft) => draft.photos.some((photo) => photo.uri === uri));
  if (!owningDraft) {
    throw new Error("Photo is not bound");
  }

  const nextUnbound = state.unboundUris.includes(uri)
    ? state.unboundUris
    : state.orderedUris.filter(
        (orderedUri) => orderedUri === uri || state.unboundUris.includes(orderedUri),
      );

  return updateDraft({ ...state, unboundUris: nextUnbound }, owningDraft.id, (draft) => ({
    ...draft,
    photos: draft.photos.filter((photo) => photo.uri !== uri),
  }));
}

export function addJerseyDraft(
  state: CaptureSessionState,
  defaults?: NewDraftDefaults,
): CaptureSessionState {
  const draftId = createCaptureSessionId();
  const empty = createEmptyDraft(draftId, defaults);
  const sized = state.sharedSize ? withSize(empty, state.sharedSize) : empty;
  const draft = state.sortingCondition ? withCondition(sized, state.sortingCondition) : sized;
  return withState(state, {
    ...state,
    drafts: [...state.drafts, draft],
    activeDraftId: draftId,
  });
}

function withCondition(draft: CaptureJerseyDraft, condition: JerseyCondition): CaptureJerseyDraft {
  return { ...draft, condition, conditionSelected: true };
}

function withSize(draft: CaptureJerseyDraft, size: JerseySize): CaptureJerseyDraft {
  return { ...draft, size, sizeSelected: true };
}

/** Samme for alle: one size for every unsaved jersey, as the Collector's own answer. */
export function applySharedSize(state: CaptureSessionState, size: JerseySize): CaptureSessionState {
  return withState(state, {
    ...state,
    sharedSize: size,
    drafts: state.drafts.map((draft) => withSize(draft, size)),
  });
}

/** Samme for alle: one condition for every unsaved jersey, also one set by itself earlier. */
export function applySharedCondition(
  state: CaptureSessionState,
  condition: JerseyCondition,
): CaptureSessionState {
  return withState(state, {
    ...state,
    sortingCondition: condition,
    drafts: state.drafts.map((draft) => withCondition(draft, condition)),
  });
}

/**
 * The condition most of the jerseys being sorted are in: preselected on every jersey, now and
 * as more piles form. A condition the Collector chose on one jersey stays.
 */
export function answerSortingCondition(
  state: CaptureSessionState,
  condition: JerseyCondition,
): CaptureSessionState {
  const before = state.sortingCondition;
  return withState(state, {
    ...state,
    sortingCondition: condition,
    drafts: state.drafts.map((draft) =>
      !draft.conditionSelected || draft.condition === before
        ? withCondition(draft, condition)
        : draft,
    ),
  });
}

/**
 * After a jersey is saved, drafts that never got a size take the saved one. A pre-selection,
 * not a hidden value: the chip shows selected and can change. Condition is never touched.
 */
export function applyStickySizeToUnselected(
  state: CaptureSessionState,
  size: JerseySize,
): CaptureSessionState {
  if (state.drafts.every((draft) => draft.sizeSelected)) {
    return state;
  }
  return withState(state, {
    ...state,
    drafts: state.drafts.map((draft) =>
      draft.sizeSelected ? draft : { ...draft, size, sizeSelected: true },
    ),
  });
}

/**
 * The Foto tile on Confirm: picked photos join this jersey by fill order (Forside, Bagside,
 * Venstre, Højre, then Andet). Never flips a single session to bulk; stops at the 10 cap.
 */
export function addPhotosToDraft(
  state: CaptureSessionState,
  draftId: string,
  uris: string[],
  source: PhotoSource = "gallery",
): CaptureSessionState {
  let draft = getDraft(state, draftId);
  const known = new Set(state.orderedUris);
  const fresh = uris.filter((uri) => !known.has(uri));
  const photoIdByUri = { ...state.photoIdByUri };
  const orderedUris = [...state.orderedUris];
  const added: CaptureSessionPhoto[] = [];

  for (const uri of fresh) {
    const role = nextAvailableRole({ ...draft, photos: [...draft.photos, ...added] });
    if (!role) {
      break;
    }
    const photoId = createPhotoId();
    photoIdByUri[uri] = photoId;
    orderedUris.push(uri);
    added.push(withPhotoId(uri, role, source, photoId));
  }

  if (added.length === 0) {
    return state;
  }
  draft = { ...draft, photos: [...draft.photos, ...added] };
  return withState(state, {
    ...state,
    orderedUris,
    photoIdByUri,
    drafts: state.drafts.map((entry) => (entry.id === draftId ? draft : entry)),
  });
}

export function setActiveDraft(state: CaptureSessionState, draftId: string): CaptureSessionState {
  if (!state.drafts.some((draft) => draft.id === draftId)) {
    throw new Error("Draft not found");
  }

  return withState(state, {
    ...state,
    activeDraftId: draftId,
  });
}

export function removeDraft(state: CaptureSessionState, draftId: string): CaptureSessionState {
  const remaining = state.drafts.filter((draft) => draft.id !== draftId);
  if (remaining.length === 0) {
    return withState(state, {
      ...state,
      drafts: remaining,
      activeDraftId: "",
    });
  }

  const nextActiveId =
    state.activeDraftId === draftId
      ? (remaining[0]?.id ?? state.activeDraftId)
      : state.activeDraftId;

  return withState(state, {
    ...state,
    drafts: remaining,
    activeDraftId: nextActiveId,
  });
}

export function switchSingleToBulkBind(state: CaptureSessionState): CaptureSessionState {
  if (state.branch !== "single") {
    return state;
  }

  return withState(state, {
    ...state,
    branch: "bulk",
  });
}

export function nextAvailableRole(draft: CaptureJerseyDraft): PhotoRole | null {
  if (!canAddPhotoToDraft(draft)) {
    return null;
  }
  for (const role of UNIVERSAL_PHOTO_ROLES) {
    if (!draft.photos.some((photo) => photo.role === role)) {
      return role;
    }
  }
  return "other";
}

export function bindUnboundPhotoToDraft(
  state: CaptureSessionState,
  uri: string,
  draftId: string,
  role?: PhotoRole,
  source: PhotoSource = "gallery",
): CaptureSessionState {
  const draft = getDraft(state, draftId);
  const targetRole = role ?? nextAvailableRole(draft);
  if (!targetRole) {
    return state;
  }

  return bindPhoto(state, uri, draftId, targetRole, source);
}

/**
 * Binds the selection into one jersey in the given order, so pick order is fill order. Photos stop
 * binding once the jersey holds the cap; the rest stay without a jersey and nothing is dropped.
 */
export function bindUnboundPhotosToDraft(
  state: CaptureSessionState,
  uris: string[],
  draftId: string,
): CaptureSessionState {
  let next = state;
  for (const uri of uris) {
    if (!next.unboundUris.includes(uri)) {
      continue;
    }
    next = bindUnboundPhotoToDraft(next, uri, draftId);
  }
  return next;
}

/** A jersey from the selection. Takes the empty draft a bulk session starts with before adding one. */
export function createDraftFromUnbound(
  state: CaptureSessionState,
  uris: string[],
  defaults?: NewDraftDefaults,
): CaptureSessionState {
  if (!uris.some((uri) => state.unboundUris.includes(uri))) {
    return state;
  }

  let next = state;
  let draftId = next.drafts.find((draft) => draft.photos.length === 0)?.id;
  if (!draftId) {
    next = addJerseyDraft(next, defaults);
    draftId = next.activeDraftId;
  }
  return setActiveDraft(bindUnboundPhotosToDraft(next, uris, draftId), draftId);
}

export function discardUnboundPhotos(
  state: CaptureSessionState,
  uris: string[],
): CaptureSessionState {
  let next = state;
  for (const uri of uris) {
    if (next.unboundUris.includes(uri)) {
      next = discardUnboundPhoto(next, uri);
    }
  }
  return next;
}

export function hasCatalogSide(draft: CaptureJerseyDraft): boolean {
  return Boolean(draft.clubId) !== Boolean(draft.nationalTeamId);
}

export { catalogSideId } from "@kit/api-contract";

export function suggestedCatalogSideId(
  suggestions: { clubId?: string | null; nationalTeamId?: string | null },
  fieldPreselect: { club?: boolean; nationalTeam?: boolean },
): string | null {
  if (fieldPreselect.club && suggestions.clubId) {
    return suggestions.clubId;
  }
  if (fieldPreselect.nationalTeam && suggestions.nationalTeamId) {
    return suggestions.nationalTeamId;
  }
  return null;
}

function sideDependentFields(draft: CaptureJerseyDraft, changed: boolean) {
  return {
    seasonId: changed ? null : draft.seasonId,
    seasonLabel: changed ? null : draft.seasonLabel,
    playerId: changed ? null : draft.playerId,
    playerName: changed ? "" : draft.playerName,
    playerNumber: changed ? "" : draft.playerNumber,
    badgeEnabled: changed ? false : draft.badgeEnabled,
    badgeId: changed ? null : draft.badgeId,
    badgeLabel: changed ? null : draft.badgeLabel,
  };
}

export function setDraftClub(
  state: CaptureSessionState,
  draftId: string,
  clubId: string,
  clubLabel?: string | null,
): CaptureSessionState {
  return updateDraft(state, draftId, (draft) => ({
    ...draft,
    clubId,
    clubLabel: clubLabel ?? draft.clubLabel,
    nationalTeamId: null,
    nationalTeamLabel: null,
    ...sideDependentFields(draft, draft.clubId !== clubId),
  }));
}

export function setDraftNationalTeam(
  state: CaptureSessionState,
  draftId: string,
  nationalTeamId: string,
  nationalTeamLabel?: string | null,
): CaptureSessionState {
  return updateDraft(state, draftId, (draft) => ({
    ...draft,
    clubId: null,
    clubLabel: null,
    nationalTeamId,
    nationalTeamLabel: nationalTeamLabel ?? draft.nationalTeamLabel,
    ...sideDependentFields(draft, draft.nationalTeamId !== nationalTeamId),
  }));
}

export function setDraftCatalogSide(
  state: CaptureSessionState,
  draftId: string,
  item: { id: string; label: string; kind?: "club" | "national_team" },
): CaptureSessionState {
  if (item.kind === "national_team") {
    return setDraftNationalTeam(state, draftId, item.id, item.label);
  }
  return setDraftClub(state, draftId, item.id, item.label);
}

export function setDraftSeason(
  state: CaptureSessionState,
  draftId: string,
  seasonId: string,
  seasonLabel?: string | null,
): CaptureSessionState {
  return updateDraft(state, draftId, (draft) => {
    const seasonChanged = draft.seasonId !== seasonId;
    return {
      ...draft,
      seasonId,
      seasonLabel: seasonLabel ?? draft.seasonLabel,
      playerId: seasonChanged ? null : draft.playerId,
      playerName: seasonChanged ? "" : draft.playerName,
      playerNumber: seasonChanged ? "" : draft.playerNumber,
      badgeId: seasonChanged ? null : draft.badgeId,
      badgeLabel: seasonChanged ? null : draft.badgeLabel,
    };
  });
}

/**
 * Fills a season the jersey never had. Unlike changing a season, it keeps the
 * player already read off the shirt.
 */
export function answerMissingSeason(
  state: CaptureSessionState,
  draftId: string,
  seasonId: string,
  seasonLabel: string,
): CaptureSessionState {
  return updateDraft(state, draftId, (draft) => ({ ...draft, seasonId, seasonLabel }));
}

export function selectDraftKitType(
  state: CaptureSessionState,
  draftId: string,
  kitType: KitType,
): CaptureSessionState {
  return updateDraft(state, draftId, (draft) => ({
    ...draft,
    kitType,
    kitTypeSelected: true,
  }));
}

export function selectDraftSize(
  state: CaptureSessionState,
  draftId: string,
  size: JerseySize,
): CaptureSessionState {
  return updateDraft(state, draftId, (draft) => ({
    ...draft,
    size,
    sizeSelected: true,
  }));
}

export function selectDraftCondition(
  state: CaptureSessionState,
  draftId: string,
  condition: JerseyCondition,
): CaptureSessionState {
  return updateDraft(state, draftId, (draft) => ({
    ...draft,
    condition,
    conditionSelected: true,
  }));
}

export function setDraftNotes(
  state: CaptureSessionState,
  draftId: string,
  notes: string,
): CaptureSessionState {
  return updateDraft(state, draftId, (draft) => ({
    ...draft,
    notes,
  }));
}

export function setDraftPlayerName(
  state: CaptureSessionState,
  draftId: string,
  playerName: string,
): CaptureSessionState {
  return updateDraft(state, draftId, (draft) => ({
    ...draft,
    playerName,
  }));
}

export function setDraftPlayer(
  state: CaptureSessionState,
  draftId: string,
  player: { id: string; name: string; number: string } | null,
): CaptureSessionState {
  return updateDraft(state, draftId, (draft) => ({
    ...draft,
    playerId: player?.id ?? null,
    playerName: player?.name ?? "",
    playerNumber: player?.number ?? "",
  }));
}

export function setDraftBadgeEnabled(
  state: CaptureSessionState,
  draftId: string,
  enabled: boolean,
): CaptureSessionState {
  return updateDraft(state, draftId, (draft) => ({
    ...draft,
    badgeEnabled: enabled,
    badgeId: enabled ? draft.badgeId : null,
    badgeLabel: enabled ? draft.badgeLabel : null,
  }));
}

export function setDraftBadge(
  state: CaptureSessionState,
  draftId: string,
  badge: { id: string; label: string } | null,
): CaptureSessionState {
  return updateDraft(state, draftId, (draft) => ({
    ...draft,
    badgeEnabled: badge !== null ? true : draft.badgeEnabled,
    badgeId: badge?.id ?? null,
    badgeLabel: badge?.label ?? null,
  }));
}

export function upsertDraftPhoto(
  state: CaptureSessionState,
  draftId: string,
  role: PhotoRole,
  uri: string,
  source: PhotoSource,
): CaptureSessionState {
  return updateDraft(state, draftId, (draft) => {
    if (role === "other") {
      if (draft.photos.some((photo) => photo.uri === uri)) {
        return draft;
      }
      if (draft.photos.length >= MAX_USER_JERSEY_PHOTOS) {
        return draft;
      }
      return {
        ...draft,
        photos: [...draft.photos, withPhotoId(uri, role, source, photoIdForUri(state, uri))],
      };
    }

    return {
      ...draft,
      photos: [
        ...draft.photos.filter((photo) => photo.role !== role),
        withPhotoId(uri, role, source, photoIdForUri(state, uri)),
      ],
    };
  });
}

export function setDraftPhotoLabel(
  state: CaptureSessionState,
  draftId: string,
  uri: string,
  label: string,
): CaptureSessionState {
  return updateDraft(state, draftId, (draft) => ({
    ...draft,
    photos: draft.photos.map((photo) => (photo.uri === uri ? { ...photo, label } : photo)),
  }));
}

export function removeDraftPhoto(
  state: CaptureSessionState,
  draftId: string,
  role: PhotoRole,
  uri?: string,
): CaptureSessionState {
  return updateDraft(state, draftId, (draft) => ({
    ...draft,
    photos: draft.photos.filter((photo) => {
      if (role === "other" && uri) {
        return photo.uri !== uri;
      }
      return photo.role !== role;
    }),
  }));
}

export function changeDraftPhotoRole(
  state: CaptureSessionState,
  draftId: string,
  fromRole: PhotoRole,
  toRole: PhotoRole,
  fromUri?: string,
): CaptureSessionState {
  if (fromRole === toRole) {
    return state;
  }

  return updateDraft(state, draftId, (draft) => {
    const sourcePhoto =
      fromRole === "other" && fromUri
        ? draft.photos.find((photo) => photo.uri === fromUri)
        : draft.photos.find((photo) => photo.role === fromRole);
    if (!sourcePhoto) {
      return draft;
    }

    const targetPhoto =
      toRole !== "other" ? draft.photos.find((photo) => photo.role === toRole) : undefined;
    if (targetPhoto) {
      return {
        ...draft,
        photos: draft.photos.map((photo) => {
          if (photo.uri === sourcePhoto.uri) {
            return { ...photo, role: toRole };
          }
          if (photo.uri === targetPhoto.uri) {
            return { ...photo, role: fromRole };
          }
          return photo;
        }),
      };
    }

    return {
      ...draft,
      photos: draft.photos.map((photo) =>
        photo.uri === sourcePhoto.uri ? { ...photo, role: toRole } : photo,
      ),
    };
  });
}

export function appendCameraShotToSession(
  state: CaptureSessionState,
  photo: CaptureSessionPhoto & { role: PhotoRole },
  source: PhotoSource = "camera",
): CaptureSessionState {
  const next = upsertDraftPhoto(state, state.activeDraftId, photo.role, photo.uri, source);
  const draft = getActiveDraft(next);
  const orderedUris = [
    ...UNIVERSAL_PHOTO_ROLES.map(
      (role) => draft.photos.find((entry) => entry.role === role)?.uri,
    ).filter((uri): uri is string => Boolean(uri)),
    ...draft.photos.filter((entry) => entry.role === "other").map((entry) => entry.uri),
  ];
  return {
    ...next,
    orderedUris,
  };
}

/** Shoot-first repeat camera: append a shot without assigning a role until Confirm. */
export function appendUnassignedCameraShotToSession(
  state: CaptureSessionState,
  uri: string,
  source: PhotoSource = "camera",
): CaptureSessionState {
  const draft = getActiveDraft(state);
  if (!canAddPhotoToDraft(draft)) {
    return state;
  }

  const next = updateDraft(state, state.activeDraftId, (current) => ({
    ...current,
    photos: [...current.photos, withPhotoId(uri, null, source, photoIdForUri(state, uri))],
  }));
  const updatedDraft = getActiveDraft(next);
  return {
    ...next,
    orderedUris: updatedDraft.photos.map((photo) => photo.uri),
  };
}

/** Apply Forside → Bagside → Venstre → Højre → Andet fill order before Confirm. */
export function applyFillOrderToDraft(
  state: CaptureSessionState,
  draftId: string,
): CaptureSessionState {
  const draft = getDraft(state, draftId);
  if (draft.photos.length === 0 || draft.photos.every((photo) => photo.role !== null)) {
    return state;
  }

  const assigned = assignPhotosFillOrderPreservingSource(draft.photos);
  const next = updateDraft(state, draftId, (current) => ({
    ...current,
    photos: assigned,
  }));
  if (draftId !== next.activeDraftId) {
    return next;
  }
  return {
    ...next,
    orderedUris: assigned.map((photo) => photo.uri),
  };
}

export function applyFillOrderToActiveDraft(state: CaptureSessionState): CaptureSessionState {
  return applyFillOrderToDraft(state, state.activeDraftId);
}

function serializableState(state: CaptureSessionState): CaptureSessionState {
  const { store: _store, ...rest } = state;
  return rest;
}

export function createMemoryCaptureSessionStore(): CaptureSessionStore {
  let snapshot: CaptureSessionState | null = null;
  return {
    save(state) {
      snapshot = structuredClone(serializableState(state));
    },
    load() {
      return snapshot ? structuredClone(snapshot) : null;
    },
    clear() {
      snapshot = null;
    },
  };
}

export function reloadCaptureSession(store: CaptureSessionStore): CaptureSessionState | null {
  const loaded = store.load();
  if (!loaded) {
    return null;
  }

  return {
    ...loaded,
    photoIdByUri: loaded.photoIdByUri ?? photoIdsForUris(loaded.orderedUris),
  };
}

export function shouldStartGroupingJob(state: CaptureSessionState): boolean {
  if (state.branch !== "bulk") {
    return false;
  }
  if (groupingAlreadyJudged(state)) {
    return false;
  }
  if (state.unboundUris.length >= 2) {
    return true;
  }
  return state.unboundUris.length >= 1 && state.drafts.some((draft) => draft.photos.length > 0);
}

function photoIdOf(state: CaptureSessionState, uri: string): string {
  return state.photoIdByUri?.[uri] ?? uri;
}

/** Every photo the session holds right now, bound or not. */
function sessionPhotoKeys(state: CaptureSessionState): string[] {
  const uris = new Set([
    ...state.orderedUris,
    ...state.unboundUris,
    ...state.drafts.flatMap((draft) => draft.photos.map((photo) => photo.uri)),
  ]);
  return [...uris].map((uri) => photoIdOf(state, uri)).sort();
}

/**
 * A finished run judged every photo the session held. Only a photo it has never seen asks Vision
 * again. Saving, binding, unbinding, discarding, parking and reopening move photos between
 * jerseys and the pile but add none, so none of them restarts grouping or spends quota.
 */
function groupingAlreadyJudged(state: CaptureSessionState): boolean {
  if (!state.groupingSettledKey) {
    return false;
  }
  const judged = new Set(state.groupingSettledKey.split(","));
  return state.unboundUris.every((uri) => judged.has(photoIdOf(state, uri)));
}

function groupingRunKey(state: CaptureSessionState): string {
  return `${unboundGroupingFingerprint(state)}|${groupingPriorGroups(state)
    .map((group) => group.photoIds.join("-"))
    .join(";")}`;
}

/** Stable key for one grouping request. Unrelated Confirm persists must not change this. */
export function groupingJobFingerprint(state: CaptureSessionState): string | null {
  if (!shouldStartGroupingJob(state)) {
    return null;
  }

  return groupingRunKey(state);
}

/** A finished (or stopped) run: remember which photos it judged, so a reopen does not ask again. */
export function markGroupingSettled(state: CaptureSessionState): CaptureSessionState {
  const { groupingJob: _done, ...rest } = state;
  return withState(state, { ...rest, groupingSettledKey: sessionPhotoKeys(state).join(",") });
}

/** Vision took the run: keep its id until the run is settled. */
export function rememberGroupingJob(
  state: CaptureSessionState,
  job: { id: string; key: string },
): CaptureSessionState {
  return withState(state, { ...state, groupingJob: job });
}

export function forgetGroupingJob(state: CaptureSessionState): CaptureSessionState {
  const { groupingJob: _gone, ...rest } = state;
  return withState(state, rest);
}

/** The run already under way for exactly these photos, if there is one. */
export function resumableGroupingJob(state: CaptureSessionState, key: string): string | null {
  return state.groupingJob?.key === key ? state.groupingJob.id : null;
}

export function groupingPriorGroups(state: CaptureSessionState): Array<{ photoIds: string[] }> {
  return state.drafts
    .map((draft) => ({
      photoIds: draft.photos
        .map((photo) => photo.photoId ?? state.photoIdByUri?.[photo.uri])
        .filter((photoId): photoId is string => Boolean(photoId)),
    }))
    .filter((group) => group.photoIds.length > 0);
}

export function unboundGroupingFingerprint(state: CaptureSessionState): string {
  return state.unboundUris
    .map((uri) => state.photoIdByUri?.[uri] ?? uri)
    .sort()
    .join(",");
}

export function uriForPhotoId(state: CaptureSessionState, photoId: string): string | null {
  const entry = Object.entries(state.photoIdByUri ?? {}).find(([, id]) => id === photoId);
  return entry?.[0] ?? null;
}

export type GroupingGroupInput = { photoIds: string[]; confidence?: number };

/** What the collector gets from one group: bound for them, a draft to check, or left loose. */
export type GroupingOutcome = "bind" | "check" | "loose";

/**
 * The per-group rule (CONTEXT.md, Vision suggestion): at or above the pre-select bar the group
 * binds automatically; from the suggest bar up to it the group becomes a draft marked Tjek;
 * below the suggest bar its photos stay without a jersey. A group with no confidence is never
 * trusted to bind, but its photos are not dropped either.
 */
export function classifyGroupingConfidence(confidence: number | undefined): GroupingOutcome {
  if (confidence === undefined) {
    return "check";
  }
  if (confidence >= VISION_CONFIDENCE_PRESELECT) {
    return "bind";
  }
  if (confidence >= VISION_CONFIDENCE_SUGGEST) {
    return "check";
  }
  return "loose";
}

function bindPhotoIdsToDraft(
  state: CaptureSessionState,
  draftId: string,
  photoIds: string[],
): CaptureSessionState {
  let next = state;
  for (const photoId of photoIds) {
    const uri = uriForPhotoId(next, photoId);
    if (!uri || !next.unboundUris.includes(uri)) {
      continue;
    }
    const draft = getDraft(next, draftId);
    if (!canAddPhotoToDraft(draft)) {
      break;
    }
    next = bindPhoto(next, uri, draftId, undefined);
  }
  return next;
}

function draftOwningAnyPhoto(state: CaptureSessionState, photoIds: string[]): string | null {
  const wanted = new Set(photoIds);
  const owner = state.drafts.find((draft) =>
    draft.photos.some((photo) => {
      const id = photo.photoId ?? state.photoIdByUri?.[photo.uri];
      return id !== undefined && wanted.has(id);
    }),
  );
  return owner?.id ?? null;
}

/** Picker order into the slots the jersey still has empty; photos that already have a role stay. */
function fillMissingRoles(state: CaptureSessionState, draftId: string): CaptureSessionState {
  const draft = getDraft(state, draftId);
  if (draft.photos.every((photo) => photo.role !== null)) {
    return state;
  }
  const used = new Set(draft.photos.map((photo) => photo.role));
  const photos = draft.photos.map((photo) => {
    if (photo.role !== null) {
      return photo;
    }
    const role: PhotoRole = UNIVERSAL_PHOTO_ROLES.find((entry) => !used.has(entry)) ?? "other";
    used.add(role);
    return { ...photo, role };
  });
  return updateDraft(state, draftId, (current) => ({ ...current, photos }));
}

/**
 * Applies every group of one Vision grouping result, each by its own confidence. A group lands on
 * the draft that already holds one of its photos, else on an empty draft, else on a new one, so a
 * group left loose never shifts the others onto the wrong jersey.
 */
export function applyGroupingSuggestion(
  state: CaptureSessionState,
  grouping: { groups: GroupingGroupInput[] },
  defaults?: NewDraftDefaults,
): CaptureSessionState {
  let next = state;
  const touched: string[] = [];

  for (const group of grouping.groups) {
    const outcome = classifyGroupingConfidence(group.confidence);
    if (outcome === "loose") {
      continue;
    }

    let draftId = draftOwningAnyPhoto(next, group.photoIds);
    const ownedBefore = draftId !== null;
    if (!draftId) {
      const bindable = group.photoIds.some((photoId) => {
        const uri = uriForPhotoId(next, photoId);
        return uri !== null && next.unboundUris.includes(uri);
      });
      if (!bindable) {
        continue;
      }
      const empty = next.drafts.find((draft) => draft.photos.length === 0);
      draftId = empty?.id ?? null;
      if (!draftId) {
        next = addJerseyDraft(next, defaults);
        draftId = next.activeDraftId;
      }
    }

    next = bindPhotoIdsToDraft(next, draftId, group.photoIds);
    if (outcome === "check" && !ownedBefore) {
      next = updateDraft(next, draftId, (draft) => ({ ...draft, needsCheck: true }));
    }
    touched.push(draftId);
  }

  for (const draftId of touched) {
    next = fillMissingRoles(next, draftId);
  }

  // Confirm opens on the first jersey that holds photos, not on the one created last.
  const first = next.drafts.find((draft) => draft.photos.length > 0);
  if (touched.length > 0 && first && first.id !== next.activeDraftId) {
    next = setActiveDraft(next, first.id);
  }

  return next;
}

/** The collector reopened the overview or finished it: the session is no longer parked. */
export function unparkSession(state: CaptureSessionState): CaptureSessionState {
  if (state.parkedAt == null) {
    return state;
  }
  return withState(state, { ...state, parkedAt: null });
}

/** Gør resten færdig senere: keep the session, let Samling show one row that reopens it. */
export function parkSession(state: CaptureSessionState, now: number): CaptureSessionState {
  return withState(state, { ...state, overview: true, parkedAt: now });
}

/** The bulk overview owns this session from here on (Confirm then advances through it). */
export function markOverviewSession(state: CaptureSessionState): CaptureSessionState {
  if (state.overview === true) {
    return state;
  }
  return withState(state, { ...state, overview: true });
}

export function appendSavedDraft(
  state: CaptureSessionState,
  saved: CaptureSavedDraft,
): CaptureSessionState {
  return withState(state, {
    ...state,
    savedDrafts: [
      ...(state.savedDrafts ?? []).filter((entry) => entry.draftId !== saved.draftId),
      saved,
    ],
  });
}

/**
 * Fortryd ophængningen: the jerseys go back to the drafts as they were before they were saved,
 * and stop counting as saved.
 */
export function restoreHungDrafts(
  state: CaptureSessionState,
  hung: readonly CaptureJerseyDraft[],
): CaptureSessionState {
  const ids = new Set(hung.map((draft) => draft.id));
  const drafts = [...hung, ...state.drafts.filter((draft) => !ids.has(draft.id))];
  return withState(state, {
    ...state,
    drafts,
    activeDraftId: hung[0]?.id ?? state.activeDraftId,
    savedDrafts: (state.savedDrafts ?? []).filter((entry) => !ids.has(entry.draftId)),
  });
}

export function sessionPhotoIds(state: CaptureSessionState): string[] {
  return Object.values(state.photoIdByUri ?? {});
}

export type IdentitySuggestionInput = {
  clubId?: string;
  clubLabel?: string;
  nationalTeamId?: string;
  nationalTeamLabel?: string;
  seasonId?: string;
  seasonLabel?: string;
  type?: KitType;
  playerId?: string;
  playerLabel?: string;
  playerNumber?: string;
  patchId?: string;
  patchLabel?: string;
};

export type IdentityFieldPreselect = {
  club?: boolean;
  nationalTeam?: boolean;
  season?: boolean;
  type?: boolean;
  player?: boolean;
  badge?: boolean;
};

export type IdentityManualEditMask = {
  club?: boolean;
  season?: boolean;
  type?: boolean;
  player?: boolean;
  badge?: boolean;
};

export function applyIdentitySuggestion(
  state: CaptureSessionState,
  draftId: string,
  suggestions: IdentitySuggestionInput,
  options: {
    fieldPreselect: IdentityFieldPreselect;
    manualEdits?: IdentityManualEditMask;
  },
): CaptureSessionState {
  const manual = options.manualEdits ?? {};
  let next = state;

  if (!manual.club && options.fieldPreselect.club && suggestions.clubId && suggestions.clubLabel) {
    next = setDraftCatalogSide(next, draftId, {
      id: suggestions.clubId,
      label: suggestions.clubLabel,
      kind: "club",
    });
  }

  if (
    !manual.club &&
    options.fieldPreselect.nationalTeam &&
    suggestions.nationalTeamId &&
    suggestions.nationalTeamLabel
  ) {
    next = setDraftCatalogSide(next, draftId, {
      id: suggestions.nationalTeamId,
      label: suggestions.nationalTeamLabel,
      kind: "national_team",
    });
  }

  if (!manual.season && options.fieldPreselect.season && suggestions.seasonId) {
    next = setDraftSeason(next, draftId, suggestions.seasonId, suggestions.seasonLabel);
  }

  if (!manual.type && options.fieldPreselect.type && suggestions.type) {
    next = selectDraftKitType(next, draftId, suggestions.type);
  }

  if (
    !manual.player &&
    options.fieldPreselect.player &&
    suggestions.playerId &&
    suggestions.playerLabel
  ) {
    next = setDraftPlayer(next, draftId, {
      id: suggestions.playerId,
      name: suggestions.playerLabel,
      number: suggestions.playerNumber ?? "",
    });
  }

  if (
    !manual.badge &&
    options.fieldPreselect.badge &&
    suggestions.patchId &&
    suggestions.patchLabel
  ) {
    next = setDraftBadge(next, draftId, {
      id: suggestions.patchId,
      label: suggestions.patchLabel,
    });
  }

  return next;
}
