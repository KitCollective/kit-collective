import { Ionicons } from "@expo/vector-icons";
import type { CatalogPickerItem, WishlistEntry } from "@kit/api-contract";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { fetchClubSeasons } from "@/api/catalog";
import { resolvePhotoUrl } from "@/api/collection";
import {
  createWishlistEntry,
  fetchWishlistEntries,
  previewWishlistMatches,
  updateWishlistEntry,
  WishlistPremiumRequiredError,
} from "@/api/wishlist";
import { useAuth } from "@/auth/AuthProvider";
import { Chip } from "@/components/chip";
import { ClubPickerOverlay } from "@/components/club-picker-overlay";
import { ConfirmDrillHeader } from "@/components/confirm-drill-header";
import { SeasonPickerOverlay } from "@/components/season-picker-overlay";
import { Button, ButtonDock } from "@/components/ui";
import {
  applyWishlistSideSelection,
  buildWishFormPickerRows,
  buildWishlistWritePayload,
  buildWishSizeOptions,
  buildWishTypeOptions,
  canSaveWishlistEntry,
  emptyWishlistCriteria,
  resolveWishlistSheetTitle,
  seedCriteriaForEdit,
  upsertWishlistEntry,
  WISH_FORM_SAVE_LABEL,
  type WishChipOption,
  type WishFormPickerRow,
  type WishlistCriteria,
  wishlistSideId,
} from "@/components/wishlist-sheet-logic";
import { readPlaceOverview, writePlaceOverview } from "@/navigation/place-overview-cache";
import { resolveWishlistPage } from "@/premium/plus-view-model";
import { useTypography } from "@/theme/brand-fonts";
import { radius, space } from "@/theme/tokens";
import { useTheme } from "@/theme/use-theme";
import {
  buildWishPreviewKey,
  type LoadedWishPreview,
  resolveWishMatchRow,
  type WishMatchRow,
} from "@/wishlist/wishlist-match-preview";

function findCachedEntry(entryId: string | null): WishlistEntry | null {
  return readPlaceOverview("wishlist")?.entries.find((entry) => entry.id === entryId) ?? null;
}

export function WishFormScreen({ entryId }: { entryId: string | null }) {
  const theme = useTheme();
  const router = useRouter();
  const { accessToken, requestPremiumAccess, closePaywall, plus } = useAuth();
  const lapsed = resolveWishlistPage(plus.accessState) === "lapsed";

  const [cachedEntry] = useState(() => findCachedEntry(entryId));
  const [criteria, setCriteria] = useState<WishlistCriteria>(() =>
    cachedEntry ? seedCriteriaForEdit(cachedEntry) : emptyWishlistCriteria(),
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
    <View style={[styles.screen, { backgroundColor: theme.canvas }]}>
      <ConfirmDrillHeader
        title={resolveWishlistSheetTitle(entryId ? "edit" : "create")}
        onBack={leave}
      />
      {seeding ? (
        <View style={styles.screen}>
          <ActivityIndicator color={theme.fillPrimary} style={styles.loader} />
        </View>
      ) : (
        <ScrollView style={styles.screen} contentContainerStyle={styles.body}>
          <View>
            <PickerRow
              row={rows.side}
              testID="wish-form-side"
              divided
              onPress={() => setClubPickerOpen(true)}
            />
            <PickerRow
              row={rows.season}
              testID="wish-form-season"
              onPress={() => void openSeasonPicker()}
            />
          </View>
          <ChipField
            label="Type"
            options={buildWishTypeOptions(criteria.type)}
            onSelect={(type) => setCriteria((current) => ({ ...current, type }))}
          />
          <ChipField
            label="Størrelse"
            options={buildWishSizeOptions(criteria.size)}
            onSelect={(size) => setCriteria((current) => ({ ...current, size }))}
          />
          {matchRow ? <MatchRow row={matchRow} accessToken={accessToken} /> : null}
        </ScrollView>
      )}

      <ButtonDock>
        <Button
          label={WISH_FORM_SAVE_LABEL}
          testID="wish-form-save"
          variant="primary"
          width="fill"
          loading={saving}
          disabled={seeding || !canSaveWishlistEntry(criteria, saving)}
          onPress={() => void handleSave()}
        />
      </ButtonDock>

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
    </View>
  );
}

/** Label-left / value-right row that opens a full-screen picker. */
function PickerRow({
  row,
  testID,
  divided = false,
  onPress,
}: {
  row: WishFormPickerRow;
  testID: string;
  divided?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const typography = useTypography();

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${row.label}, ${row.value}`}
      accessibilityState={{ disabled: row.disabled }}
      disabled={row.disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        divided && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.borderSubtle,
        },
        pressed && { backgroundColor: theme.fillSecondary },
        row.disabled && styles.rowDisabled,
      ]}
    >
      <Text style={[typography.body, { color: theme.contentSecondary }]}>{row.label}</Text>
      <Text
        style={[
          typography.label,
          styles.rowValue,
          { color: row.unset ? theme.contentMuted : theme.contentPrimary },
        ]}
        numberOfLines={1}
      >
        {row.value}
      </Text>
      <Ionicons name="chevron-forward" size={18} color={theme.contentMuted} />
    </Pressable>
  );
}

function ChipField<T extends string>({
  label,
  options,
  onSelect,
}: {
  label: string;
  options: WishChipOption<T>[];
  onSelect: (value: T | null) => void;
}) {
  const theme = useTheme();
  const typography = useTypography();

  return (
    <View style={styles.field}>
      <Text style={[typography.label, { color: theme.contentPrimary }]}>{label}</Text>
      <View style={styles.chipRow} accessibilityRole="radiogroup">
        {options.map((option) => (
          <Chip
            key={option.value ?? "all"}
            label={option.label}
            selected={option.selected}
            accessibilityRole="radio"
            onPress={() => onSelect(option.value)}
          />
        ))}
      </View>
    </View>
  );
}

/** How many jerseys the criteria match right now, with up to two of them. */
function MatchRow({ row, accessToken }: { row: WishMatchRow; accessToken: string | null }) {
  const theme = useTheme();
  const typography = useTypography();

  return (
    <View
      testID="wish-form-matches"
      accessible
      accessibilityLabel={row.label}
      accessibilityLiveRegion="polite"
      style={[styles.matchRow, { backgroundColor: theme.fillSecondary }]}
    >
      {row.thumbs.map((thumb) =>
        thumb.thumbUrl ? (
          <Image
            key={thumb.jerseyId}
            source={{
              uri: resolvePhotoUrl(thumb.thumbUrl),
              headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
            }}
            style={[styles.matchThumb, { backgroundColor: theme.canvas }]}
            resizeMode="cover"
          />
        ) : (
          <View
            key={thumb.jerseyId}
            style={[styles.matchThumb, { backgroundColor: theme.canvas }]}
          />
        ),
      )}
      <Text style={[typography.label, styles.matchLabel, { color: theme.contentPrimary }]}>
        {row.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  loader: {
    marginTop: space.insetMd,
  },
  body: {
    padding: space.insetMd,
    gap: space.insetMd,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.gapSm,
    minHeight: 56,
  },
  rowDisabled: {
    opacity: 0.5,
  },
  rowValue: {
    flex: 1,
    textAlign: "right",
  },
  matchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.gapSm,
    padding: space.insetSm,
    borderRadius: radius.md,
    minHeight: 66,
  },
  matchThumb: {
    width: 40,
    height: 50,
    borderRadius: radius.sm,
  },
  matchLabel: {
    flex: 1,
  },
  field: {
    gap: space.gapSm,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.gapSm,
  },
});
