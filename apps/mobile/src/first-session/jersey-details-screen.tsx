import type { CatalogPickerItem, VisionJobResponse } from "@kit/api-contract";
import { resolveVisionSaveAction } from "@kit/api-contract";
import {
  JERSEY_SIZE_LABELS_DA,
  JERSEY_SIZES,
  KIT_TYPE_LABELS_DA,
  KIT_TYPES,
  PHOTO_ROLES,
  type PhotoRole,
  UNIVERSAL_PHOTO_ROLES,
  type UniversalPhotoRole,
} from "@kit/domain";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { fetchClubSeasons, searchCatalogClubs } from "@/api/catalog";
import { saveUserJersey } from "@/api/collection";
import { fetchVisionJob, logVisionAction, startVisionSuggest } from "@/api/vision";
import { useAuth } from "@/auth/AuthProvider";
import { clearPersistedCaptureSession } from "@/capture/captureFlow";
import {
  addJerseyDraft,
  appendUnboundPhotos,
  applyIdentitySuggestion,
  bindUnboundPhotoToDraft,
  canAddPhotoToDraft,
  canSave,
  catalogSideId,
  changeDraftPhotoRole,
  discardUnboundPhoto,
  getDraft,
  photoUriForRole,
  removeDraft,
  removeDraftPhoto,
  selectDraftCondition,
  selectDraftKitType,
  selectDraftSize,
  setActiveDraft,
  setDraftCatalogSide,
  setDraftNotes,
  setDraftPhotoLabel,
  setDraftSeason,
  suggestedCatalogSideId,
  switchSingleToBulkBind,
  upsertDraftPhoto,
} from "@/capture/captureSession";
import {
  formatCatalogMissBannerMessage,
  formatCatalogMissSheetMessage,
  resolveVisionCatalogMissHint,
} from "@/capture/catalogMissHint";
import { resolveConfirmBanner } from "@/capture/confirmBanner";
import { resolveConfirmLightboxUri, resolveConfirmStripUri } from "@/capture/confirmPhotoUri";
import { draftPhotoFingerprint } from "@/capture/confirmVisionScope";
import { expoGalleryPickerAdapter, expoUploadFilesAdapter } from "@/capture/expoPickerAdapters";
import { buildSuggestOnlyVisionJob } from "@/capture/identitySuggestOnly";
import { buildIdentitySuggestRequest } from "@/capture/identitySuggestRequest";
import { captureQualityForRole, readPreparedPhotoBase64 } from "@/capture/photoBytes";
import { warmDevicePrepareForDraftRuntime } from "@/capture/photoPrepareRuntime";
import { pickGalleryPhotos } from "@/capture/pickGalleryPhotos";
import { pickUploadFiles } from "@/capture/pickUploadFiles";
import { getSaveBlockMessage } from "@/capture/saveBlockMessage";
import { showSaveFailureToast } from "@/capture/saveFailureToast";
import { scheduleOriginalPhotoUploads } from "@/capture/uploadPhotoOriginal";
import { usePersistedCaptureSession } from "@/capture/usePersistedCaptureSession";
import { BulkChrome } from "@/components/bulk/BulkChrome";
import { UnboundPhotosRow } from "@/components/bulk/UnboundPhotosRow";
import { Banner, ListRow, SearchField, Sheet } from "@/components/catalog-ui";
import { Chip } from "@/components/chip";
import { PhotoLightbox } from "@/components/photo-lightbox";
import { PhotoSlot } from "@/components/photo-slot";
import { Button, ButtonDock } from "@/components/ui";
import { shouldGateFirstSessionSave } from "@/first-session/first-session-entitlement";
import { JerseyConditionScale } from "@/jersey-detail/jersey-condition-scale";
import { copy } from "@/locales";
import { markJerseySaved } from "@/session/addSession";
import { useTypography } from "@/theme/brand-fonts";
import { motion, radius, space } from "@/theme/tokens";
import { useReduceMotion } from "@/theme/use-reduce-motion";
import { useTheme } from "@/theme/use-theme";

const MIN_CLUB_SEARCH_LENGTH = 2;
const VISION_TIMEOUT_MS = 12_000;
const ADD_PHOTO_ROLE: PhotoRole = "other";

type JerseyDetailsScreenProps = {
  captureSessionId: string;
  jerseysSavedInSession: number;
  /** Called when the last/only jersey is saved and host should enter result Collection. */
  onSaved: () => void;
  /** Mid-bulk: a jersey was saved; stay on details and bump session save count. */
  onJerseySavedInDump?: () => void;
};

export function JerseyDetailsScreen({
  captureSessionId,
  jerseysSavedInSession,
  onSaved,
  onJerseySavedInDump,
}: JerseyDetailsScreenProps) {
  const theme = useTheme();
  const typography = useTypography();
  const reduceMotion = useReduceMotion();
  const sessionId = captureSessionId;
  const { accessToken, requestPremiumAccess } = useAuth();
  const { state, mutate } = usePersistedCaptureSession(sessionId);

  const [clubSheetOpen, setClubSheetOpen] = useState(false);
  const [seasonSheetOpen, setSeasonSheetOpen] = useState(false);
  const [detailsSheetOpen, setDetailsSheetOpen] = useState(false);
  const [clubQuery, setClubQuery] = useState("");
  const [clubResults, setClubResults] = useState<CatalogPickerItem[]>([]);
  const [seasonResults, setSeasonResults] = useState<CatalogPickerItem[]>([]);
  const [selectedSeasonLabel, setSelectedSeasonLabel] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [loadingSeasons, setLoadingSeasons] = useState(false);
  const [saving, setSaving] = useState(false);
  const [catalogMiss, setCatalogMiss] = useState(false);
  const [catalogMissHint, setCatalogMissHint] = useState<string | null>(null);
  const [searchError, setSearchError] = useState(false);
  const [visionJobId, setVisionJobId] = useState<string | null>(null);
  const [visionPolling, setVisionPolling] = useState(false);
  const [visionSuggestion, setVisionSuggestion] = useState<VisionJobResponse | null>(null);
  const [saveBlockMessage, setSaveBlockMessage] = useState<string | null>(null);
  const [photoCapMessage, setPhotoCapMessage] = useState<string | null>(null);
  const [lightboxRole, setLightboxRole] = useState<PhotoRole | null>(null);
  const [lightboxSourceUri, setLightboxSourceUri] = useState<string | null>(null);
  const [lightboxUri, setLightboxUri] = useState<string | null>(null);
  const [stripPhotoUris, setStripPhotoUris] = useState<Record<PhotoRole, string | undefined>>({
    front: undefined,
    back: undefined,
    left: undefined,
    right: undefined,
    other: undefined,
  });
  const [otherStripUris, setOtherStripUris] = useState<Record<string, string>>({});
  const suggestionOpacity = useRef(new Animated.Value(0)).current;
  const clubManuallySet = useRef(false);
  const seasonManuallySet = useRef(false);
  const kitTypeManuallySet = useRef(false);
  const appliedVisionJobId = useRef<string | null>(null);
  const visionStartAttempted = useRef(false);
  const prevVisionScopeRef = useRef<{ draftId: string | null; photoFingerprint: string | null }>({
    draftId: null,
    photoFingerprint: null,
  });

  const draft = state ? getDraft(state, state.activeDraftId) : null;
  const clubId = draft?.clubId;
  const nationalTeamId = draft?.nationalTeamId;
  const seasonId = draft?.seasonId;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const isBulk = state?.branch === "bulk";
  const visionDraftId = draft?.id ?? null;
  const visionPhotoFingerprint = draftPhotoFingerprint(draft);

  useEffect(() => {
    if (!draft) {
      setStripPhotoUris({
        front: undefined,
        back: undefined,
        left: undefined,
        right: undefined,
        other: undefined,
      });
      setOtherStripUris({});
      return;
    }

    warmDevicePrepareForDraftRuntime(draft);

    let cancelled = false;
    void Promise.all(
      PHOTO_ROLES.map(async (role) => {
        const uri = photoUriForRole(draft, role);
        if (!uri) {
          return [role, undefined] as const;
        }
        try {
          const stripUri = await resolveConfirmStripUri(uri, role);
          return [role, stripUri] as const;
        } catch {
          return [role, uri] as const;
        }
      }),
    ).then((entries) => {
      if (!cancelled) {
        const next: Record<PhotoRole, string | undefined> = {
          front: undefined,
          back: undefined,
          left: undefined,
          right: undefined,
          other: undefined,
        };
        for (const [role, uri] of entries) {
          next[role] = uri;
        }
        setStripPhotoUris(next);
      }
    });

    const otherPhotos = draft.photos.filter(
      (photo): photo is typeof photo & { role: "other" } => photo.role === "other",
    );
    void Promise.all(
      otherPhotos.map(async (photo) => {
        try {
          const stripUri = await resolveConfirmStripUri(photo.uri, "other");
          return [photo.uri, stripUri] as const;
        } catch {
          return [photo.uri, photo.uri] as const;
        }
      }),
    ).then((entries) => {
      if (!cancelled) {
        setOtherStripUris(Object.fromEntries(entries));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [draft]);

  useEffect(() => {
    if (!lightboxRole || !lightboxSourceUri) {
      setLightboxUri(null);
      return;
    }

    let cancelled = false;
    void resolveConfirmLightboxUri(lightboxSourceUri, lightboxRole)
      .then((uri) => {
        if (!cancelled) {
          setLightboxUri(uri);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLightboxUri(lightboxSourceUri);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [lightboxRole, lightboxSourceUri]);

  useEffect(() => {
    const sideId = catalogSideId({ clubId, nationalTeamId });
    if (!accessToken || !sideId) {
      return;
    }

    let cancelled = false;
    void fetchClubSeasons(accessToken, sideId).then((response) => {
      if (!cancelled) {
        setSeasonResults(response.seasons);
        if (seasonId) {
          const match = response.seasons.find((season) => season.id === seasonId);
          if (match) {
            setSelectedSeasonLabel(match.label);
          }
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [accessToken, clubId, nationalTeamId, seasonId]);

  const runClubSearch = useCallback(
    async (query: string) => {
      const trimmed = query.trim();

      if (!accessToken || trimmed.length === 0) {
        setClubResults([]);
        setCatalogMiss(false);
        setSearchError(false);
        return;
      }

      setSearching(true);
      setSearchError(false);

      try {
        const response = await searchCatalogClubs(accessToken, trimmed, "da");
        setClubResults(response.clubs);
        setCatalogMiss(trimmed.length >= MIN_CLUB_SEARCH_LENGTH && response.clubs.length === 0);
      } catch {
        setClubResults([]);
        setCatalogMiss(false);
        setSearchError(true);
      } finally {
        setSearching(false);
      }
    },
    [accessToken],
  );

  useEffect(() => {
    if (!clubSheetOpen) {
      return;
    }

    const handle = setTimeout(() => {
      void runClubSearch(clubQuery);
    }, 300);

    return () => clearTimeout(handle);
  }, [clubQuery, clubSheetOpen, runClubSearch]);

  const fadeInSuggestion = useCallback(() => {
    suggestionOpacity.setValue(reduceMotion ? 1 : 0);
    if (reduceMotion) {
      return;
    }
    Animated.timing(suggestionOpacity, {
      toValue: 1,
      duration: motion.fast,
      useNativeDriver: true,
    }).start();
  }, [reduceMotion, suggestionOpacity]);

  const applyVisionSuggestions = useCallback(
    async (job: VisionJobResponse) => {
      if (job.status !== "ready" || !job.suggestions) {
        if (job.catalogMiss) {
          setCatalogMiss(true);
          setCatalogMissHint(resolveVisionCatalogMissHint(job));
        }
        return;
      }

      const suggestions = job.suggestions;
      const fieldPreselect = job.fieldPreselect ?? {};
      const shouldPreselect = Boolean(
        fieldPreselect.club || fieldPreselect.season || fieldPreselect.type,
      );

      if (!shouldPreselect) {
        setVisionSuggestion(job);
        fadeInSuggestion();
        return;
      }

      mutate((current) =>
        applyIdentitySuggestion(current, current.activeDraftId, suggestions, {
          fieldPreselect,
          manualEdits: {
            club: clubManuallySet.current,
            season: seasonManuallySet.current,
            type: kitTypeManuallySet.current,
          },
        }),
      );

      if (!seasonManuallySet.current && suggestions.seasonLabel && fieldPreselect.season) {
        setSelectedSeasonLabel(suggestions.seasonLabel);
      }

      const suggestedSideId = suggestedCatalogSideId(suggestions, fieldPreselect);
      if (!seasonManuallySet.current && accessToken && suggestedSideId) {
        const seasons = await fetchClubSeasons(accessToken, suggestedSideId);
        setSeasonResults(seasons.seasons);
      }

      const suggestOnlyJob = buildSuggestOnlyVisionJob(job, {
        club: clubManuallySet.current,
        season: seasonManuallySet.current,
        type: kitTypeManuallySet.current,
      });
      if (suggestOnlyJob) {
        setVisionSuggestion(suggestOnlyJob);
        fadeInSuggestion();
        return;
      }

      fadeInSuggestion();
    },
    [accessToken, fadeInSuggestion, mutate],
  );

  useEffect(() => {
    const prev = prevVisionScopeRef.current;
    const draftChanged = prev.draftId !== visionDraftId;
    const photosChanged = prev.photoFingerprint !== visionPhotoFingerprint;
    prevVisionScopeRef.current = {
      draftId: visionDraftId,
      photoFingerprint: visionPhotoFingerprint,
    };

    if (!accessToken || !visionDraftId || !visionPhotoFingerprint) {
      return;
    }

    if (draftChanged) {
      setVisionJobId(null);
      setVisionPolling(false);
      setVisionSuggestion(null);
      visionStartAttempted.current = false;
      appliedVisionJobId.current = null;
      clubManuallySet.current = false;
      seasonManuallySet.current = false;
      kitTypeManuallySet.current = false;
      setSelectedSeasonLabel(null);
      setCatalogMiss(false);
      setCatalogMissHint(null);
    } else if (!photosChanged) {
      return;
    } else {
      setVisionJobId(null);
      setVisionPolling(false);
      setVisionSuggestion(null);
      visionStartAttempted.current = false;
      appliedVisionJobId.current = null;
      setCatalogMiss(false);
      setCatalogMissHint(null);
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        const currentDraft = draftRef.current;
        if (!currentDraft) {
          return;
        }
        visionStartAttempted.current = true;
        try {
          const payload = await buildIdentitySuggestRequest(currentDraft);
          const jobId = await startVisionSuggest(accessToken, payload);
          if (!cancelled) {
            setVisionJobId(jobId);
            setVisionPolling(true);
          }
        } catch {
          // Vision is optional — Save must not wait.
        }
      })();
    }, 500);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [accessToken, visionDraftId, visionPhotoFingerprint]);

  useEffect(() => {
    if (!accessToken || !visionJobId || !visionPolling) {
      return;
    }

    let cancelled = false;
    const startedAt = Date.now();
    const poll = async () => {
      if (Date.now() - startedAt >= VISION_TIMEOUT_MS) {
        if (!cancelled) {
          setVisionPolling(false);
        }
        return;
      }

      try {
        const job = await fetchVisionJob(accessToken, visionJobId);
        if (cancelled) {
          return;
        }

        if (job.status === "pending") {
          return;
        }

        setVisionPolling(false);

        if (job.status === "ready" && appliedVisionJobId.current !== job.jobId) {
          appliedVisionJobId.current = job.jobId;
          if (job.catalogMiss) {
            setCatalogMiss(true);
            setCatalogMissHint(resolveVisionCatalogMissHint(job));
          }
          if (job.suggestions) {
            await applyVisionSuggestions(job);
          }
        }
      } catch {
        if (!cancelled) {
          setVisionPolling(false);
        }
      }
    };

    const interval = setInterval(() => {
      void poll();
    }, 2000);
    void poll();

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [accessToken, visionJobId, visionPolling, applyVisionSuggestions]);

  const pickPhotoForRole = async (role: PhotoRole, replaceUri?: string) => {
    if (!draft) {
      return;
    }

    if (isBulk && role !== "other") {
      return;
    }

    if (!replaceUri && !canAddPhotoToDraft(draft)) {
      setPhotoCapMessage(copy.capture.photos.capHelper);
      return;
    }

    const uris = await pickGalleryPhotos(
      {
        quality: captureQualityForRole(role),
      },
      expoGalleryPickerAdapter,
    );

    if (!uris?.[0] || !sessionId) {
      return;
    }

    setPhotoCapMessage(null);
    const uri = uris[0];
    const existingLabel =
      replaceUri && role === "other"
        ? draft.photos.find((photo) => photo.uri === replaceUri)?.label
        : undefined;
    mutate((current) => {
      const draftId = current.activeDraftId;
      const base =
        replaceUri && role === "other"
          ? removeDraftPhoto(current, draftId, "other", replaceUri)
          : current;
      const next = upsertDraftPhoto(base, draftId, role, uri, "gallery");
      if (existingLabel) {
        return setDraftPhotoLabel(next, draftId, uri, existingLabel);
      }
      return next;
    });
  };

  const openClubSheet = () => {
    setClubQuery(catalogMissHint ?? "");
    setClubResults([]);
    setSearchError(false);
    setClubSheetOpen(true);
  };

  const selectClub = async (club: CatalogPickerItem) => {
    clubManuallySet.current = true;
    seasonManuallySet.current = false;
    setSelectedSeasonLabel(null);
    mutate((current) => setDraftCatalogSide(current, current.activeDraftId, club));
    setCatalogMiss(false);
    setCatalogMissHint(null);
    setClubSheetOpen(false);
    setSeasonSheetOpen(true);

    if (!accessToken) {
      return;
    }

    setLoadingSeasons(true);
    try {
      const response = await fetchClubSeasons(accessToken, club.id);
      setSeasonResults(response.seasons);
    } catch {
      setSeasonResults([]);
    } finally {
      setLoadingSeasons(false);
    }
  };

  const applySuggestionBanner = async () => {
    if (!visionSuggestion?.suggestions || !accessToken) {
      return;
    }

    const suggestions = visionSuggestion.suggestions;
    mutate((current) => {
      let next = current;
      if (suggestions.clubId && suggestions.clubLabel) {
        clubManuallySet.current = true;
        next = setDraftCatalogSide(next, next.activeDraftId, {
          id: suggestions.clubId,
          label: suggestions.clubLabel,
          kind: "club",
        });
      }
      if (suggestions.nationalTeamId && suggestions.nationalTeamLabel) {
        clubManuallySet.current = true;
        next = setDraftCatalogSide(next, next.activeDraftId, {
          id: suggestions.nationalTeamId,
          label: suggestions.nationalTeamLabel,
          kind: "national_team",
        });
      }
      if (suggestions.seasonId) {
        seasonManuallySet.current = true;
        next = setDraftSeason(next, next.activeDraftId, suggestions.seasonId);
      }
      if (suggestions.seasonLabel) {
        setSelectedSeasonLabel(suggestions.seasonLabel);
      }
      if (suggestions.type) {
        kitTypeManuallySet.current = true;
        next = selectDraftKitType(next, next.activeDraftId, suggestions.type);
      }
      return next;
    });

    const sideId = catalogSideId(suggestions);
    if (sideId) {
      const seasons = await fetchClubSeasons(accessToken, sideId);
      setSeasonResults(seasons.seasons);
    }

    setVisionSuggestion(null);
  };

  const dismissVisionSuggestion = () => {
    setVisionSuggestion(null);
  };

  const handleAddPhotoPress = () => {
    if (!draft) {
      return;
    }

    if (!canAddPhotoToDraft(draft)) {
      setPhotoCapMessage(copy.capture.photos.capHelper);
      return;
    }

    void pickPhotoForRole("other");
  };

  const handlePhotoSlotPress = (role: PhotoRole) => {
    if (!state || !draft) {
      return;
    }

    const uri = photoUriForRole(draft, role);
    if (uri) {
      setLightboxRole(role);
      setLightboxSourceUri(uri);
      return;
    }

    if (isBulk) {
      const firstUnbound = state.unboundUris[0];
      if (firstUnbound) {
        mutate((current) =>
          bindUnboundPhotoToDraft(current, firstUnbound, current.activeDraftId, role),
        );
      }
      return;
    }

    void pickPhotoForRole(role);
  };

  const handleLightboxReplace = () => {
    if (!lightboxRole) {
      return;
    }
    const role = lightboxRole;
    const replaceUri = lightboxSourceUri ?? undefined;
    setLightboxRole(null);
    setLightboxSourceUri(null);
    setLightboxUri(null);
    void pickPhotoForRole(role, replaceUri);
  };

  const handleLightboxDelete = () => {
    if (!lightboxRole || !lightboxSourceUri) {
      return;
    }
    const role = lightboxRole;
    const uri = lightboxSourceUri;
    mutate((current) => removeDraftPhoto(current, current.activeDraftId, role, uri));
    setLightboxRole(null);
    setLightboxSourceUri(null);
    setLightboxUri(null);
  };

  const handleLightboxChangeRole = (toRole: PhotoRole) => {
    if (!lightboxRole) {
      return;
    }
    const fromRole = lightboxRole;
    mutate((current) =>
      changeDraftPhotoRole(
        current,
        current.activeDraftId,
        fromRole,
        toRole,
        lightboxSourceUri ?? undefined,
      ),
    );
    setLightboxRole(toRole);
  };

  const handleLightboxChangeLabel = (label: string) => {
    if (!lightboxSourceUri) {
      return;
    }
    mutate((current) =>
      setDraftPhotoLabel(current, current.activeDraftId, lightboxSourceUri, label),
    );
  };

  const handleBindUnboundPhoto = (uri: string) => {
    if (draft && !canAddPhotoToDraft(draft)) {
      setPhotoCapMessage(copy.capture.photos.capHelper);
      return;
    }

    setPhotoCapMessage(null);
    mutate((current) => bindUnboundPhotoToDraft(current, uri, current.activeDraftId));
  };

  const handleDiscardUnboundPhoto = (uri: string) => {
    mutate((current) => discardUnboundPhoto(current, uri));
  };

  const handleUploadToSandbox = async () => {
    const uris = await pickUploadFiles({ allowsMultipleSelection: true }, expoUploadFilesAdapter);
    if (!uris?.length) {
      return;
    }
    mutate((current) => appendUnboundPhotos(current, uris));
  };

  const handleSelectDraft = (draftId: string) => {
    mutate((current) => setActiveDraft(current, draftId));
  };

  const handleAddJersey = () => {
    mutate((current) =>
      addJerseyDraft(current.branch === "single" ? switchSingleToBulkBind(current) : current),
    );
  };

  const handleMoreJerseysInUpload = () => {
    mutate(switchSingleToBulkBind);
  };

  const activeBanner = resolveConfirmBanner({
    // Save failure is an animated bottom toast now, not an inline banner.
    saveError: false,
    visionSuggestionVisible: Boolean(visionSuggestion?.suggestions),
    catalogMiss,
    clubSheetOpen,
  });

  const handleSave = async () => {
    if (!draft || !sessionId) {
      return;
    }

    const block = getSaveBlockMessage(draft);
    if (block) {
      setSaveBlockMessage(block);
      return;
    }

    if (
      !accessToken ||
      (!draft.clubId && !draft.nationalTeamId) ||
      !draft.seasonId ||
      !draft.kitType ||
      !draft.size ||
      !draft.condition
    ) {
      return;
    }

    if (shouldGateFirstSessionSave({ jerseysSavedInSession })) {
      const granted = await requestPremiumAccess();
      if (!granted) {
        return;
      }
    }

    setSaving(true);

    try {
      const photoPayload = await Promise.all(
        draft.photos
          .filter((photo): photo is typeof photo & { role: PhotoRole } => photo.role !== null)
          .map(async (photo) => ({
            role: photo.role,
            source: photo.source,
            contentBase64: await readPreparedPhotoBase64(photo.uri, photo.role, "display"),
            ...(photo.role === "other" && photo.label?.trim() ? { label: photo.label.trim() } : {}),
          })),
      );

      const response = await saveUserJersey(accessToken, {
        draftId: draft.id,
        ...(draft.clubId ? { clubId: draft.clubId } : { nationalTeamId: draft.nationalTeamId! }),
        seasonId: draft.seasonId,
        catalogKitId: null,
        type: draft.kitType,
        size: draft.size,
        condition: draft.condition,
        visionJobId: visionJobId ?? undefined,
        photos: photoPayload,
      });

      scheduleOriginalPhotoUploads(
        accessToken,
        draft.photos
          .filter((photo): photo is typeof photo & { role: PhotoRole } => photo.role !== null)
          .map((photo, index) => ({
            id: response.jersey.photos[index]?.id ?? "",
            uri: photo.uri,
            role: photo.role,
          }))
          .filter((entry) => entry.id.length > 0),
      );

      const jobIdForLog = response.visionJobId ?? visionJobId;
      if (jobIdForLog) {
        try {
          const job = await fetchVisionJob(accessToken, jobIdForLog);
          const resolved = resolveVisionSaveAction({
            status: job.status,
            suggestions: job.suggestions,
            selectedClubId: draft.clubId ?? undefined,
            selectedNationalTeamId: draft.nationalTeamId ?? undefined,
            selectedSeasonId: draft.seasonId,
            selectedKitType: draft.kitType,
          });

          await logVisionAction(accessToken, {
            jobId: jobIdForLog,
            action: resolved.action,
            userJerseyId: response.jersey.id,
            clubId: resolved.clubId,
            seasonId: resolved.seasonId,
            type: resolved.type,
          });
        } catch {
          // Logging must not block navigation after Save.
        }
      }

      markJerseySaved();

      if (state?.branch === "bulk") {
        const nextState = mutate((current) => {
          let next = removeDraft(current, draft.id);
          if (next.drafts.length === 0 && next.unboundUris.length > 0) {
            next = addJerseyDraft(next);
          }
          return next;
        });

        if (nextState && nextState.drafts.length > 0) {
          onJerseySavedInDump?.();
          return;
        }

        clearPersistedCaptureSession(sessionId);
        onSaved();
        return;
      }

      clearPersistedCaptureSession(sessionId);
      onSaved();
    } catch {
      // Fire-and-forget danger toast with a Prøv igen retry — Save never waits on it.
      showSaveFailureToast(() => void handleSave());
    } finally {
      setSaving(false);
    }
  };

  if (!sessionId || !draft) {
    return null;
  }

  const universalPhotoUris: Record<UniversalPhotoRole, string | undefined> = {
    front: stripPhotoUris.front,
    back: stripPhotoUris.back,
    left: stripPhotoUris.left,
    right: stripPhotoUris.right,
  };
  const otherPhotos = draft.photos.filter(
    (photo): photo is typeof photo & { role: "other" } => photo.role === "other",
  );
  const photoList = [
    ...UNIVERSAL_PHOTO_ROLES.filter((role) => universalPhotoUris[role]),
    ...otherPhotos.map((photo) => photo.uri),
  ];
  const selectedClub =
    draft.clubId && draft.clubLabel
      ? { id: draft.clubId, label: draft.clubLabel }
      : draft.nationalTeamId && draft.nationalTeamLabel
        ? { id: draft.nationalTeamId, label: draft.nationalTeamLabel }
        : null;
  const selectedSeason =
    draft.seasonId && selectedSeasonLabel
      ? { id: draft.seasonId, label: selectedSeasonLabel }
      : null;
  const showAddPhotoSlot = canAddPhotoToDraft(draft);
  const dockHelper = saveBlockMessage ?? getSaveBlockMessage(draft);
  const saveEnabled = canSave(draft);
  const saveLabel =
    isBulk && state.drafts.length > 1
      ? copy.firstSession.jerseyDetails.saveAndNext
      : copy.firstSession.jerseyDetails.save;
  const activeJerseyIndex =
    state?.drafts.findIndex((entry) => entry.id === state.activeDraftId) ?? -1;
  const activeTabLabel =
    activeJerseyIndex >= 0
      ? copy.firstSession.jerseyDetails.jerseyTab(activeJerseyIndex + 1)
      : copy.firstSession.jerseyDetails.jersey;

  return (
    <View style={[styles.container, { backgroundColor: theme.canvas }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Text style={[typography.title, { color: theme.contentPrimary }]}>
          {copy.firstSession.jerseyDetails.title}
        </Text>
        <Text style={[typography.body, { color: theme.contentMuted }]}>
          {copy.firstSession.jerseyDetails.intro}
        </Text>

        {isBulk && state ? (
          <BulkChrome
            state={state}
            onSelectDraft={handleSelectDraft}
            onAddJersey={handleAddJersey}
          />
        ) : null}

        <View style={styles.section}>
          <Text style={[typography.label, { color: theme.contentPrimary }]}>
            {copy.firstSession.jerseyDetails.photos}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.photoRow}
          >
            {UNIVERSAL_PHOTO_ROLES.map((role) => (
              <PhotoSlot
                key={role}
                role={role}
                uri={universalPhotoUris[role]}
                onPress={() => handlePhotoSlotPress(role)}
              />
            ))}
            {otherPhotos.map((photo) => (
              <PhotoSlot
                key={photo.uri}
                role={photo.role}
                uri={otherStripUris[photo.uri] ?? photo.uri}
                caption={photo.label}
                onPress={() => {
                  setLightboxRole("other");
                  setLightboxSourceUri(photo.uri);
                }}
              />
            ))}
            {showAddPhotoSlot ? (
              <PhotoSlot
                key="add-photo"
                role={ADD_PHOTO_ROLE}
                variant="add"
                onPress={handleAddPhotoPress}
              />
            ) : null}
          </ScrollView>
          {photoCapMessage ? (
            <Text style={[typography.caption, { color: theme.contentMuted }]}>
              {photoCapMessage}
            </Text>
          ) : null}
          {photoList.length === 0 ? (
            <Text style={[typography.caption, { color: theme.contentMuted }]}>
              {copy.firstSession.jerseyDetails.photoRequired}
            </Text>
          ) : photoList.length < UNIVERSAL_PHOTO_ROLES.length ? (
            <Text style={[typography.caption, { color: theme.contentMuted }]}>
              {copy.firstSession.jerseyDetails.photosRecommended}
            </Text>
          ) : null}
        </View>

        {state ? (
          <UnboundPhotosRow
            uris={state.unboundUris}
            activeTabLabel={activeTabLabel}
            onPressPhoto={handleBindUnboundPhoto}
            onDiscardPhoto={handleDiscardUnboundPhoto}
            onUpload={() => void handleUploadToSandbox()}
          />
        ) : null}

        {visionPolling ? (
          <View
            accessibilityLabel={copy.firstSession.jerseyDetails.suggestionLoading}
            style={[styles.visionSkeleton, { backgroundColor: theme.surface }]}
          >
            <View style={[styles.visionSkeletonBar, { backgroundColor: theme.fillSecondary }]} />
            <View
              style={[styles.visionSkeletonBarShort, { backgroundColor: theme.fillSecondary }]}
            />
          </View>
        ) : null}

        {activeBanner === "visionSuggestion" && visionSuggestion?.suggestions ? (
          <Animated.View style={{ opacity: suggestionOpacity }}>
            <Banner
              tone="info"
              message={copy.firstSession.jerseyDetails.suggestion(
                [
                  visionSuggestion.suggestions.clubLabel,
                  visionSuggestion.suggestions.seasonLabel,
                  visionSuggestion.suggestions.type
                    ? KIT_TYPE_LABELS_DA[visionSuggestion.suggestions.type]
                    : null,
                ].filter((part): part is string => Boolean(part)),
              )}
              action={
                <View style={styles.visionActions}>
                  <Button
                    label={copy.firstSession.jerseyDetails.useSuggestion}
                    variant="tertiary"
                    onPress={() => void applySuggestionBanner()}
                  />
                  <Button
                    label={copy.firstSession.jerseyDetails.dismissSuggestion}
                    variant="tertiary"
                    onPress={dismissVisionSuggestion}
                  />
                </View>
              }
            />
          </Animated.View>
        ) : null}

        {activeBanner === "catalogMiss" ? (
          <Banner
            tone="info"
            message={formatCatalogMissBannerMessage(catalogMissHint)}
            action={
              <Button
                label={copy.firstSession.jerseyDetails.upgradeSoon}
                variant="tertiary"
                disabled
              />
            }
          />
        ) : null}

        <View style={styles.section}>
          <Text style={[typography.label, { color: theme.contentPrimary }]}>
            {copy.firstSession.jerseyDetails.club}
          </Text>
          <ListRow
            title={selectedClub?.label ?? copy.firstSession.jerseyDetails.chooseClub}
            onPress={openClubSheet}
            selected={selectedClub !== null}
          />
        </View>

        {selectedClub ? (
          <View style={styles.section}>
            <Text style={[typography.label, { color: theme.contentPrimary }]}>
              {copy.firstSession.jerseyDetails.season}
            </Text>
            <ListRow
              title={selectedSeason?.label ?? copy.firstSession.jerseyDetails.chooseSeason}
              onPress={() => setSeasonSheetOpen(true)}
              selected={selectedSeason !== null}
            />
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={[typography.label, { color: theme.contentPrimary }]}>
            {copy.firstSession.jerseyDetails.type}
          </Text>
          <View style={styles.chipRow}>
            {KIT_TYPES.map((value) => (
              <Chip
                key={value}
                label={KIT_TYPE_LABELS_DA[value]}
                selected={draft.kitTypeSelected && draft.kitType === value}
                accessibilityRole="radio"
                onPress={() => {
                  kitTypeManuallySet.current = true;
                  mutate((current) => selectDraftKitType(current, current.activeDraftId, value));
                }}
              />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[typography.label, { color: theme.contentPrimary }]}>
            {copy.firstSession.jerseyDetails.size}
          </Text>
          <View style={styles.chipRow}>
            {JERSEY_SIZES.map((value) => (
              <Chip
                key={value}
                label={JERSEY_SIZE_LABELS_DA[value]}
                selected={draft.sizeSelected && draft.size === value}
                accessibilityRole="radio"
                onPress={() => {
                  mutate((current) => selectDraftSize(current, current.activeDraftId, value));
                }}
              />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[typography.label, { color: theme.contentPrimary }]}>
            {copy.jerseyDetail.condition.title}
          </Text>
          <Text style={[typography.caption, { color: theme.contentSecondary }]}>
            {copy.jerseyDetail.condition.hint}
          </Text>
          <JerseyConditionScale
            testID="condition-scale"
            value={draft.conditionSelected ? draft.condition : null}
            onChange={(value) => {
              mutate((current) => selectDraftCondition(current, current.activeDraftId, value));
            }}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => setDetailsSheetOpen(true)}
          style={styles.detailsLink}
        >
          <Text style={[typography.label, { color: theme.contentSecondary }]}>
            {copy.firstSession.jerseyDetails.moreDetails}
          </Text>
        </Pressable>

        {!isBulk ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.firstSession.jerseyDetails.moreJerseys}
            accessibilityHint={copy.firstSession.jerseyDetails.moreJerseysHint}
            onPress={handleMoreJerseysInUpload}
            style={styles.detailsLink}
          >
            <Text style={[typography.label, { color: theme.contentSecondary }]}>
              {copy.firstSession.jerseyDetails.moreJerseys}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <ButtonDock>
        {dockHelper ? (
          <Text style={[typography.caption, { color: theme.contentMuted }]}>{dockHelper}</Text>
        ) : null}
        <Button
          label={saveLabel}
          variant="primary"
          width="fill"
          loading={saving}
          disabled={!saveEnabled}
          onPress={() => void handleSave()}
        />
      </ButtonDock>

      <Sheet
        visible={clubSheetOpen}
        title={copy.firstSession.jerseyDetails.chooseClub}
        onDismiss={() => setClubSheetOpen(false)}
      >
        <SearchField
          variant="catalog"
          accessibilityLabel={copy.firstSession.jerseyDetails.searchClub}
          placeholder={copy.firstSession.jerseyDetails.searchClub}
          value={clubQuery}
          onChangeText={setClubQuery}
          onClear={() => setClubQuery("")}
        />

        {catalogMiss ? (
          <Banner
            tone="info"
            message={formatCatalogMissSheetMessage(catalogMissHint)}
            action={
              <Button
                label={copy.firstSession.jerseyDetails.upgradeSoon}
                variant="tertiary"
                disabled
              />
            }
          />
        ) : null}

        {searchError ? (
          <Banner
            tone="warning"
            message={copy.firstSession.jerseyDetails.searchFailed}
            action={
              <Button
                label={copy.firstSession.jerseyDetails.retry}
                variant="tertiary"
                onPress={() => void runClubSearch(clubQuery)}
              />
            }
          />
        ) : null}

        {searching ? (
          <ActivityIndicator color={theme.fillPrimary} style={styles.loader} />
        ) : (
          <ScrollView keyboardShouldPersistTaps="handled">
            {clubResults.map((club) => (
              <ListRow
                key={club.id}
                title={club.label}
                selected={selectedClub?.id === club.id}
                onPress={() => void selectClub(club)}
              />
            ))}
          </ScrollView>
        )}
      </Sheet>

      <Sheet
        visible={seasonSheetOpen}
        title={copy.firstSession.jerseyDetails.chooseSeason}
        onDismiss={() => setSeasonSheetOpen(false)}
      >
        {loadingSeasons ? (
          <ActivityIndicator color={theme.fillPrimary} style={styles.loader} />
        ) : (
          <ScrollView keyboardShouldPersistTaps="handled">
            {seasonResults.map((season) => (
              <ListRow
                key={season.id}
                title={season.label}
                selected={selectedSeason?.id === season.id}
                onPress={() => {
                  seasonManuallySet.current = true;
                  setSelectedSeasonLabel(season.label);
                  mutate((current) => setDraftSeason(current, current.activeDraftId, season.id));
                  setSeasonSheetOpen(false);
                }}
              />
            ))}
          </ScrollView>
        )}
      </Sheet>

      <Sheet
        visible={detailsSheetOpen}
        title={copy.firstSession.jerseyDetails.moreDetails}
        onDismiss={() => setDetailsSheetOpen(false)}
      >
        <Text style={[typography.label, { color: theme.contentPrimary }]}>
          {copy.firstSession.jerseyDetails.notes}
        </Text>
        <Text style={[typography.caption, { color: theme.contentMuted }]}>
          {copy.firstSession.jerseyDetails.notesSessionOnly}
        </Text>
        <TextInput
          accessibilityLabel={copy.firstSession.jerseyDetails.notes}
          multiline
          placeholder={copy.firstSession.jerseyDetails.notesPlaceholder}
          placeholderTextColor={theme.contentMuted}
          value={draft.notes}
          onChangeText={(text) => {
            mutate((current) => setDraftNotes(current, current.activeDraftId, text));
          }}
          style={[
            styles.notesInput,
            typography.body,
            {
              color: theme.contentPrimary,
              borderColor: theme.borderSubtle,
              backgroundColor: theme.surface,
              borderRadius: radius.sm,
            },
          ]}
        />
      </Sheet>

      {lightboxRole !== null && lightboxUri ? (
        <PhotoLightbox
          visible
          role={lightboxRole}
          uri={lightboxUri}
          label={draft.photos.find((photo) => photo.uri === lightboxSourceUri)?.label ?? ""}
          onDismiss={() => {
            setLightboxRole(null);
            setLightboxSourceUri(null);
            setLightboxUri(null);
          }}
          onReplace={handleLightboxReplace}
          onDelete={handleLightboxDelete}
          onChangeRole={handleLightboxChangeRole}
          onChangeLabel={handleLightboxChangeLabel}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: space.insetLg,
    gap: space.gapLg,
    paddingBottom: space.insetLg,
  },
  section: {
    gap: space.gapSm,
  },
  photoRow: {
    flexDirection: "row",
    gap: space.gapSm,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.gapSm,
  },
  loader: {
    paddingVertical: space.insetLg,
  },
  visionActions: {
    flexDirection: "row",
    gap: space.gapSm,
  },
  visionSkeleton: {
    gap: space.gapSm,
    paddingVertical: space.insetSm,
  },
  visionSkeletonBar: {
    height: 12,
    width: "72%",
    borderRadius: radius.sm,
  },
  visionSkeletonBarShort: {
    height: 12,
    width: "44%",
    borderRadius: radius.sm,
  },
  detailsLink: {
    minHeight: 44,
    justifyContent: "center",
  },
  notesInput: {
    minHeight: 120,
    borderWidth: 1,
    padding: space.insetMd,
    textAlignVertical: "top",
  },
});
