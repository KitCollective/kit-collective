import type { VisionJobResponse, VisionSeasonSuggestion } from "@kit/api-contract";
import type { JerseyCondition, JerseySize, KitType, PhotoRole, PhotoSource } from "@kit/domain";

export type CaptureBranch = "single" | "bulk";

export type CaptureSessionPhoto = {
  /** Stable id for Vision grouping — assigned when the photo enters the session. */
  photoId?: string;
  uri: string;
  role: PhotoRole | null;
  source: PhotoSource;
  /** Beskrivelse when role is other. */
  label?: string;
};

/** What a landed identity read left on its jersey, so no screen asks Vision about it again. */
export type DraftIdentityRead = {
  /** `identityRunKey` of the photos that were read. */
  key: string;
  jobId: string | null;
  /** Low-confidence guess waiting for the Collector. */
  suggestion: VisionJobResponse | null;
  /** Vision, not the Collector, filled the facts. */
  applied: boolean;
  catalogMiss: boolean;
  catalogMissHint: string | null;
  /** Vision found this side but not the season. Absent on reads saved before it. */
  seasonOffer?: DraftSeasonOffer | null;
};

/** The seasons Vision offered for one side, best first; none is a valid offer. */
export type DraftSeasonOffer = {
  sideId: string;
  seasons: VisionSeasonSuggestion[];
};

export type CaptureJerseyDraft = {
  id: string;
  clubId: string | null;
  clubLabel: string | null;
  nationalTeamId: string | null;
  nationalTeamLabel: string | null;
  seasonId: string | null;
  kitType: KitType | null;
  size: JerseySize | null;
  condition: JerseyCondition | null;
  kitTypeSelected: boolean;
  sizeSelected: boolean;
  conditionSelected: boolean;
  notes: string;
  playerName: string;
  playerId: string | null;
  playerNumber: string;
  seasonLabel: string | null;
  badgeEnabled: boolean;
  badgeId: string | null;
  badgeLabel: string | null;
  photos: CaptureSessionPhoto[];
  /** Vision grouped these photos with middling confidence (suggest band): the overview shows Tjek. */
  needsCheck?: boolean;
  identityRead?: DraftIdentityRead;
};

/** What the bulk overview keeps of a jersey after Gem: enough for its Gemt row. */
export type CaptureSavedDraft = {
  draftId: string;
  thumbUri: string | null;
  clubLabel: string | null;
  seasonLabel: string | null;
  kitType: KitType | null;
};

export type CaptureSessionState = {
  sessionId: string;
  branch: CaptureBranch;
  orderedUris: string[];
  unboundUris: string[];
  photoIdByUri?: Record<string, string>;
  /** Set once the bulk overview owns this session (Vision on, four or more photos). */
  overview?: boolean;
  /** When the collector chose Gør resten færdig senere; Samling shows one parked row while set. */
  parkedAt?: number | null;
  /** Unbound-photo fingerprint of the last finished grouping run, so a reopen does not re-ask Vision. */
  groupingSettledKey?: string;
  /** The run Vision is working on, so an app that was closed fetches it instead of asking again. */
  groupingJob?: { id: string; key: string };
  /** Jerseys saved from the overview, kept for their Gemt rows. */
  savedDrafts?: CaptureSavedDraft[];
  drafts: CaptureJerseyDraft[];
  activeDraftId: string;
  /** The Collector's answer, while the photos sorted, to the condition most jerseys are in. */
  sortingCondition?: JerseyCondition;
  /** The size the Collector gave every jersey at once; a jersey made later takes it too. */
  sharedSize?: JerseySize;
  store?: CaptureSessionStore;
};

export type CaptureSessionMutator = (
  updater: (current: CaptureSessionState) => CaptureSessionState,
) => CaptureSessionState | null;

export type CaptureSessionStore = {
  save(state: CaptureSessionState): void;
  load(): CaptureSessionState | null;
  clear(): void;
};
