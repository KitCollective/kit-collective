import type { CollectionJersey } from "@kit/api-contract";
import { KIT_TYPES } from "@kit/domain";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  type LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import { fetchClubSeasons, fetchSeasonPatches } from "@/api/catalog";
import { Mark, Sheet, useSheetScroll } from "@/components/catalog-ui";
import { Chip } from "@/components/chip";
import { Button } from "@/components/ui";
import {
  type ClubChangeCopy,
  type JerseyEdit,
  type JerseyFactKey,
  jerseyFactSheetCopy,
  seasonDecades,
  sortSeasonsNewestFirst,
} from "@/jersey-detail/jersey-edit";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Icon, Text } from "@/ui";
import { SizeSegment } from "@/ui/size-segment";

type Option = { key: string; label: string; selected: boolean; edit: JerseyEdit };

type FactSheetProps = {
  visible: boolean;
  /** Null while no fact sheet is open; the last fact stays rendered while the sheet closes. */
  factKey: ChipFactKey | null;
  jersey: CollectionJersey;
  accessToken: string | null;
  onSelect: (edit: JerseyEdit) => void;
  onDismiss: () => void;
  onModalHide: () => void;
};

type PatchOption = { id: string; label: string };

/** The facts picked in this sheet; Stand has its own sheet with the scale. */
type ChipFactKey = Exclude<JerseyFactKey, "condition">;

/**
 * Type, Størrelse and Badge: one Sheet `form` for that fact only, Chip `single-select` for Type
 * and Badge and the `SizeSegment` for Størrelse. A tap saves and closes. Badge options are the current season's patches plus Ingen.
 */
export function JerseyFactSheet({
  visible,
  factKey,
  jersey,
  accessToken,
  onSelect,
  onDismiss,
  onModalHide,
}: FactSheetProps) {
  const theme = useKitTheme();
  const lastKey = useRef<ChipFactKey>("type");
  if (factKey) {
    lastKey.current = factKey;
  }
  const key = lastKey.current;
  const sheet = jerseyFactSheetCopy(key, jersey);

  const [loadedPatches, setLoadedPatches] = useState<{
    seasonId: string;
    items: PatchOption[];
  } | null>(null);
  const [patchesLoading, setPatchesLoading] = useState(false);
  const [patchesError, setPatchesError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || factKey !== "badge" || !accessToken) {
      return;
    }
    let cancelled = false;
    setPatchesLoading(true);
    setPatchesError(null);
    void fetchSeasonPatches(accessToken, jersey.seasonId)
      .then((response) => {
        if (!cancelled) {
          setLoadedPatches({
            seasonId: jersey.seasonId,
            items: response.items.map((item) => ({ id: item.id, label: item.label })),
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadedPatches(null);
          setPatchesError(copy.jerseyDetail.factSheet.badgesError);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPatchesLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [visible, factKey, accessToken, jersey.seasonId]);

  // Only patches fetched for the jersey's current season: a season change must not show the old list.
  const patches = loadedPatches?.seasonId === jersey.seasonId ? loadedPatches.items : [];
  const options = optionsFor(key, jersey, patches);

  return (
    <Sheet
      visible={visible}
      title={sheet.title}
      titleAccessibilityLabel={sheet.accessibilityLabel}
      onDismiss={onDismiss}
      onModalHide={onModalHide}
    >
      {key === "size" ? (
        <View testID="jersey-detail-sheet-size">
          <SizeSegment
            label={sheet.title}
            testIDPrefix="jersey-detail-option-size"
            value={jersey.size ?? null}
            onChange={(value) => {
              onSelect({ kind: "size", value });
              onDismiss();
            }}
          />
        </View>
      ) : (
        <View
          accessibilityRole="radiogroup"
          testID={`jersey-detail-sheet-${key}`}
          style={[styles.chips, { gap: theme.space.sm }]}
        >
          {options.map((option) => (
            <Chip
              key={option.key}
              label={option.label}
              selected={option.selected}
              accessibilityRole="radio"
              testID={`jersey-detail-option-${key}-${option.key}`}
              onPress={() => {
                onSelect(option.edit);
                onDismiss();
              }}
            />
          ))}
        </View>
      )}
      {key === "badge" && patchesLoading ? (
        <ActivityIndicator color={theme.color.fillPrimary} />
      ) : null}
      {key === "badge" && patchesError ? (
        <Text variant="caption" color="contentSecondary">
          {patchesError}
        </Text>
      ) : null}
      {key === "badge" && !patchesLoading && !patchesError && patches.length === 0 ? (
        <Text variant="caption" color="contentSecondary">
          {copy.jerseyDetail.factSheet.noBadges}
        </Text>
      ) : null}
    </Sheet>
  );
}

function optionsFor(
  key: ChipFactKey,
  jersey: CollectionJersey,
  patches: readonly PatchOption[],
): Option[] {
  switch (key) {
    case "type":
      return KIT_TYPES.map((value) => ({
        key: value,
        label: copy.labels.kitType[value],
        selected: jersey.type === value,
        edit: { kind: "type", value },
      }));
    case "size":
      // Størrelse is the SizeSegment, not chips.
      return [];
    case "badge": {
      const currentId = jersey.patches?.[0]?.id ?? null;
      return [
        {
          key: "none",
          label: copy.jerseyDetail.factSheet.noBadge,
          selected: currentId === null,
          edit: { kind: "badge", patch: null },
        },
        ...patches.map(
          (patch): Option => ({
            key: patch.id,
            label: patch.label,
            selected: currentId === patch.id,
            edit: { kind: "badge", patch },
          }),
        ),
      ];
    }
    default: {
      const _exhaustive: never = key;
      return _exhaustive;
    }
  }
}

type SeasonSheetProps = {
  visible: boolean;
  title: string;
  /** The club or national team whose seasons are listed. */
  sideId: string | null;
  currentSeasonId: string | null;
  accessToken: string | null;
  onSelect: (season: { id: string; label: string }) => void;
  onDismiss: () => void;
  onModalHide: () => void;
};

const SEASON_LIST_MAX = 0.4;

/**
 * Season: the club's seasons, newest first, with decade chips that jump the list. The current
 * season carries a check Mark. A tap saves and closes.
 */
export function JerseySeasonSheet({
  visible,
  title,
  sideId,
  currentSeasonId,
  accessToken,
  onSelect,
  onDismiss,
  onModalHide,
}: SeasonSheetProps) {
  const theme = useKitTheme();
  const { height } = useWindowDimensions();
  const listRef = useRef<Animated.ScrollView>(null);
  const rowTops = useRef(new Map<string, number>());
  const [loaded, setLoaded] = useState<{
    sideId: string;
    seasons: { id: string; label: string }[];
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !accessToken || !sideId) {
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    rowTops.current.clear();
    void fetchClubSeasons(accessToken, sideId)
      .then((response) => {
        if (!cancelled) {
          setLoaded({ sideId, seasons: sortSeasonsNewestFirst(response.seasons) });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoaded(null);
          setError(copy.jerseyDetail.seasonSheet.error);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [visible, accessToken, sideId]);

  // Only the seasons of the side being edited: the club-season step must not show the old club's list.
  const seasons = loaded?.sideId === sideId ? loaded.seasons : [];
  const decades = seasonDecades(seasons);
  const sheetScroll = useSheetScroll();

  const jumpTo = (seasonId: string) => {
    const top = rowTops.current.get(seasonId);
    if (top !== undefined) {
      listRef.current?.scrollTo({ y: top, animated: true });
    }
  };

  const list = (
    <Animated.ScrollView
      ref={listRef}
      onScroll={sheetScroll?.scrollHandler}
      scrollEventThrottle={16}
      style={{ maxHeight: height * SEASON_LIST_MAX }}
      testID="jersey-detail-season-list"
    >
      {seasons.map((season) => {
        const selected = season.id === currentSeasonId;
        return (
          <Pressable
            key={season.id}
            accessibilityRole="button"
            accessibilityLabel={
              selected ? copy.jerseyDetail.seasonSheet.current(season.label) : season.label
            }
            accessibilityState={{ selected }}
            onLayout={(event: LayoutChangeEvent) => {
              rowTops.current.set(season.id, event.nativeEvent.layout.y);
            }}
            onPress={() => {
              onSelect(season);
              onDismiss();
            }}
            testID={`jersey-detail-season-option-${season.label}`}
            style={({ pressed }) => [
              styles.seasonRow,
              {
                minHeight: theme.size.row,
                gap: theme.space.md,
                paddingHorizontal: theme.space.sm,
              },
              (pressed || selected) && { backgroundColor: theme.color.fillSecondary },
            ]}
          >
            <Mark label={season.label} />
            <View style={styles.seasonLabel}>
              <Text variant="body">{season.label}</Text>
            </View>
            {selected ? <Icon name="checkmark" /> : null}
          </Pressable>
        );
      })}
    </Animated.ScrollView>
  );

  return (
    <Sheet visible={visible} title={title} onDismiss={onDismiss} onModalHide={onModalHide}>
      {decades.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: theme.space.sm, paddingBottom: theme.space.sm }}
          accessibilityLabel={copy.jerseyDetail.seasonSheet.jumpToDecade}
        >
          {decades.map((decade) => (
            <Chip
              key={decade.label}
              label={decade.label}
              testID={`jersey-detail-decade-${decade.label}`}
              onPress={() => jumpTo(decade.firstSeasonId)}
            />
          ))}
        </ScrollView>
      ) : null}
      {loading ? <ActivityIndicator color={theme.color.fillPrimary} /> : null}
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
      {!loading && !error && seasons.length === 0 ? (
        <Text variant="caption" color="contentSecondary">
          {copy.jerseyDetail.seasonSheet.empty}
        </Text>
      ) : null}
      {sheetScroll ? (
        <GestureDetector gesture={sheetScroll.scrollGesture}>{list}</GestureDetector>
      ) : (
        list
      )}
    </Sheet>
  );
}

type ClubChangeSheetProps = {
  visible: boolean;
  copy: ClubChangeCopy | null;
  onConfirm: () => void;
  onKeep: () => void;
  onModalHide: () => void;
};

/**
 * Changing club is the only edit that asks first: what is kept, what is reset. Nothing is
 * saved before the primary is tapped; the tertiary keeps the current club.
 */
export function JerseyClubChangeSheet({
  visible,
  copy,
  onConfirm,
  onKeep,
  onModalHide,
}: ClubChangeSheetProps) {
  const theme = useKitTheme();
  const last = useRef<ClubChangeCopy | null>(null);
  if (copy) {
    last.current = copy;
  }
  const shown = last.current;

  return (
    <Sheet
      visible={visible}
      title={shown?.title ?? ""}
      onDismiss={onKeep}
      onModalHide={onModalHide}
    >
      {shown ? (
        <View style={{ gap: theme.space.lg }} testID="jersey-detail-club-change">
          <View
            accessible
            accessibilityLabel={shown.accessibilityLabel}
            style={{ gap: theme.space.md }}
          >
            <ChangeList heading={shown.keptHeading} items={shown.kept} />
            {shown.reset.length > 0 ? (
              <ChangeList heading={shown.resetHeading} items={shown.reset} />
            ) : null}
          </View>
          <View style={{ gap: theme.space.sm }}>
            <Button
              label={shown.confirmLabel}
              variant="primary"
              width="fill"
              onPress={onConfirm}
              testID="jersey-detail-club-change-confirm"
            />
            <Button
              label={shown.keepLabel}
              variant="tertiary"
              width="fill"
              onPress={onKeep}
              testID="jersey-detail-club-change-keep"
            />
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}

function ChangeList({ heading, items }: { heading: string; items: readonly string[] }) {
  const theme = useKitTheme();

  return (
    <View style={{ gap: theme.space.sm }}>
      <Text variant="caption" color="contentSecondary">
        {heading}
      </Text>
      <Text variant="body">{items.join(" · ")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  seasonRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  seasonLabel: {
    flex: 1,
  },
});
