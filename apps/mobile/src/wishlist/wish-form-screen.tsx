import type { CatalogPickerItem, WishlistEntry } from "@kit/api-contract";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { fetchClubSeasons } from "@/api/catalog";
import {
  createWishlistEntry,
  fetchWishlistEntries,
  previewWishlistMatches,
  updateWishlistEntry,
  WishlistPremiumRequiredError,
} from "@/api/wishlist";
import { useAuth } from "@/auth/AuthProvider";
import { ClubPickerOverlay } from "@/components/club-picker-overlay";
import { SeasonPickerOverlay } from "@/components/season-picker-overlay";
import {
  applyWishlistSideSelection,
  buildWishFormPickerRows,
  buildWishlistWritePayload,
  buildWishTypeOptions,
  canSaveWishlistEntry,
  resolveWishlistSheetTitle,
  seedCriteriaForEdit,
  upsertWishlistEntry,
  type WishlistCriteria,
  wishlistSideId,
} from "@/components/wishlist-sheet-logic";
import { copy } from "@/locales";
import { readPlaceOverview, writePlaceOverview } from "@/navigation/place-overview-cache";
import { resolveWishlistPage } from "@/premium/plus-view-model";
import { DrillHeader, Screen } from "@/ui";
import { SizeSegment } from "@/ui/size-segment";
import {
  buildWishPreviewKey,
  type LoadedWishPreview,
  resolveWishMatchRow,
} from "@/wishlist/wishlist-match-preview";
import { WishChoices } from "./wish-choices";
import {
  MatchRow,
  WishField,
  WishFormBody,
  WishPickerRow,
  WishPickerRows,
  WishSaveDock,
} from "./wish-form-fields";
import { type WishSeedParams, wishSeedCriteria } from "./wish-seed";
import { WishlistLoading } from "./wishlist-list";

function findCachedEntry(entryId: string | null): WishlistEntry | null {
  return readPlaceOverview("wishlist")?.entries.find((entry) => entry.id === entryId) ?? null;
}

export function WishFormScreen({
  entryId,
  seed,
}: {
  entryId: string | null;
  /** What a new wish starts with. A wish being edited reads its own entry instead. */
  seed?: WishSeedParams;
}) {
  const router = useRouter();
  const { accessToken, requestPremiumAccess, closePaywall, plus } = useAuth();
  const lapsed = resolveWishlistPage(plus.accessState) === "lapsed";

  const [cachedEntry] = useState(() => findCachedEntry(entryId));
  const [criteria, setCriteria] = useState<WishlistCriteria>(() =>
    cachedEntry ? seedCriteriaForEdit(cachedEntry) : wishSeedCriteria(entryId ? {} : (seed ?? {})),
  );
  const [seeding, setSeeding] = useState(entryId !== null && cachedEntry === null);
  const [saving, setSaving] = useState(false);
  const [clubPickerOpen, setClubPickerOpen] = useState(false);
  const [seasonPickerOpen, setSeasonPickerOpen] = useState(false);
  const [seasonOptions, setSeasonOptions] = useState<CatalogPickerItem[]>([]);
  const [loadingSeasons, setLoadingSeasons] = useState(false);

  const leave = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(tabs)/wishlist");
    }
  }, [router]);

  // A form left open when Plus expired could only fail on save.
  useEffect(() => {
    if (lapsed) {
      leave();
    }
  }, [lapsed, leave]);

  // A wish the list has not cached is fetched; one that no longer exists closes the form.
  useEffect(() => {
    if (!seeding || !accessToken) {
      return;
    }
    let cancelled = false;
    void fetchWishlistEntries(accessToken)
      .then((response) => {
        if (cancelled) {
          return;
        }
        const entry = response.entries.find((candidate) => candidate.id === entryId);
        if (!entry) {
          leave();
          return;
        }
        setCriteria(seedCriteriaForEdit(entry));
        setSeeding(false);
      })
      .catch(() => {
        if (!cancelled) {
          leave();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [seeding, accessToken, entryId, leave]);

  const [loadedPreview, setLoadedPreview] = useState<LoadedWishPreview | null>(null);
  const previewKey = buildWishPreviewKey(criteria);

  // The row is extra information: if the request fails it stays away and Gem ønske still works.
  useEffect(() => {
    if (previewKey === null || !accessToken) {
      return;
    }
    let cancelled = false;
    void previewWishlistMatches(accessToken, JSON.parse(previewKey))
      .then((preview) => {
        if (!cancelled) {
          setLoadedPreview({ key: previewKey, preview });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [previewKey, accessToken]);

  const matchRow = resolveWishMatchRow(criteria, loadedPreview);

  const sideId = wishlistSideId(criteria);

  const loadSeasonOptions = useCallback(
    async (clubId: string) => {
      if (!accessToken) {
        return;
      }

      setLoadingSeasons(true);
      try {
        const response = await fetchClubSeasons(accessToken, clubId);
        setSeasonOptions(response.seasons);
      } catch {
        setSeasonOptions([]);
      } finally {
        setLoadingSeasons(false);
      }
    },
    [accessToken],
  );

  const openSeasonPicker = async () => {
    if (!sideId) {
      return;
    }

    setSeasonPickerOpen(true);
    if (seasonOptions.length === 0) {
      await loadSeasonOptions(sideId);
    }
  };

  const handleSideSelected = async (side: {
    id: string;
    label: string;
    kind?: "club" | "national_team";
  }) => {
    setCriteria((current) => applyWishlistSideSelection(current, side));
    setSeasonOptions([]);
    setClubPickerOpen(false);
    setSeasonPickerOpen(true);
    await loadSeasonOptions(side.id);
  };

  const handleSave = async () => {
    if (!accessToken || !canSaveWishlistEntry(criteria, saving)) {
      return;
    }

    setSaving(true);
    try {
      const payload = buildWishlistWritePayload(criteria);
      const saved = entryId
        ? await updateWishlistEntry(accessToken, entryId, payload)
        : await createWishlistEntry(accessToken, payload);
      const cached = readPlaceOverview("wishlist");
      writePlaceOverview("wishlist", {
        entries: upsertWishlistEntry(cached?.entries ?? [], saved),
      });
      leave();
    } catch (error) {
      if (error instanceof WishlistPremiumRequiredError) {
        closePaywall();
        await requestPremiumAccess();
      }
    } finally {
      setSaving(false);
    }
  };

  const rows = buildWishFormPickerRows(criteria);

  return (
    <Screen>
      <DrillHeader
        title={resolveWishlistSheetTitle(entryId ? "edit" : "create")}
        backLabel={copy.wishlist.form.back}
        onBack={leave}
      />
      <WishFormBody>
        {seeding ? (
          <WishlistLoading />
        ) : (
          <>
            <WishPickerRows>
              <WishPickerRow
                row={rows.side}
                testID="wish-form-side"
                onPress={() => setClubPickerOpen(true)}
              />
              <WishPickerRow
                row={rows.season}
                testID="wish-form-season"
                printed
                onPress={() => void openSeasonPicker()}
              />
            </WishPickerRows>
            <WishField label={copy.wishlist.form.type}>
              <WishChoices
                label={copy.wishlist.form.type}
                options={buildWishTypeOptions(criteria.type)}
                onSelect={(type) => setCriteria((current) => ({ ...current, type }))}
              />
            </WishField>
            <WishField label={copy.wishlist.form.size}>
              <SizeSegment
                label={copy.wishlist.form.size}
                allLabel={copy.wishlist.form.any}
                testIDPrefix="wish-form-size"
                value={criteria.size}
                onChange={(size) => setCriteria((current) => ({ ...current, size }))}
              />
            </WishField>
          </>
        )}
      </WishFormBody>

      <WishSaveDock
        label={copy.wishlist.save}
        loading={saving}
        disabled={seeding || !canSaveWishlistEntry(criteria, saving)}
        onSave={() => void handleSave()}
      >
        {matchRow ? <MatchRow row={matchRow} accessToken={accessToken} /> : null}
      </WishSaveDock>

      {clubPickerOpen && accessToken ? (
        <ClubPickerOverlay
          visible={clubPickerOpen}
          accessToken={accessToken}
          selectedClubId={sideId}
          onSelect={(item) => void handleSideSelected(item)}
          onDismiss={() => setClubPickerOpen(false)}
        />
      ) : null}

      {seasonPickerOpen && accessToken && sideId ? (
        <SeasonPickerOverlay
          visible={seasonPickerOpen}
          seasons={seasonOptions}
          selectedId={criteria.season?.id ?? null}
          loading={loadingSeasons}
          onSelect={(season) => {
            setCriteria((current) => ({
              ...current,
              season: { id: season.id, label: season.label },
            }));
          }}
          onDismiss={() => setSeasonPickerOpen(false)}
        />
      ) : null}
    </Screen>
  );
}
