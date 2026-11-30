import type { CatalogPickerItem } from "@kit/api-contract";
import { KIT_TYPE_LABELS_DA, KIT_TYPES } from "@kit/domain";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView } from "react-native";
import { fetchClubSeasons } from "@/api/catalog";
import { useAuth } from "@/auth/AuthProvider";
import { captureScrollStyle } from "@/capture/capture-style";
import {
  catalogSideId,
  selectDraftKitType,
  setDraftCatalogSide,
  setDraftPlayer,
  setDraftSeason,
} from "@/capture/captureSession";
import {
  clearConfirmSeasonEdited,
  markConfirmClubEdited,
  markConfirmKitTypeEdited,
  markConfirmPlayerEdited,
  markConfirmSeasonEdited,
} from "@/capture/confirmManualEdits";
import { useConfirmExit } from "@/capture/use-confirm-exit";
import { useConfirmSave } from "@/capture/useConfirmSave";
import { ClubPickerOverlay } from "@/components/club-picker-overlay";
import { PlayerPickerOverlay } from "@/components/player-picker-overlay";
import { SeasonPickerOverlay } from "@/components/season-picker-overlay";
import { useKitTheme } from "@/kit-theme";
import { Button, ChoiceRow, Crest, DrillHeader, Inset, Screen, Text } from "@/ui";

type DataPickerKind = "club" | "season" | "player";

export function ConfirmDataScreen() {
  const router = useRouter();
  const theme = useKitTheme();
  const { sessionId, visionSideHint } = useLocalSearchParams<{
    sessionId: string;
    visionSideHint?: string;
  }>();
  const { accessToken } = useAuth();
  const { state, isSessionResolved, mutate, draft, handleCommitDrill } = useConfirmSave({
    sessionId,
  });
  useConfirmExit(sessionId, state, isSessionResolved);

  const [openPicker, setOpenPicker] = useState<DataPickerKind | null>(null);
  const [liveSeasons, setLiveSeasons] = useState<CatalogPickerItem[]>([]);
  const [seasonsLoading, setSeasonsLoading] = useState(false);
  const [seasonsError, setSeasonsError] = useState<string | null>(null);
  const sideId = catalogSideId({
    clubId: draft?.clubId ?? null,
    nationalTeamId: draft?.nationalTeamId ?? null,
  });

  useEffect(() => {
    if (!accessToken || !sideId) {
      setLiveSeasons([]);
      setSeasonsLoading(false);
      setSeasonsError(null);
      return;
    }

    let cancelled = false;
    setLiveSeasons([]);
    setSeasonsLoading(true);
    setSeasonsError(null);
    void fetchClubSeasons(accessToken, sideId)
      .then((response) => {
        if (cancelled) {
          return;
        }
        setLiveSeasons(response.seasons);
      })
      .catch(() => {
        if (cancelled) {
          return;
        }
        setLiveSeasons([]);
        setSeasonsError("Kunne ikke hente sæsoner.");
      })
      .finally(() => {
        if (!cancelled) {
          setSeasonsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [accessToken, sideId]);

  if (!sessionId || !draft) {
    return null;
  }

  const sideLabel = draft.clubLabel ?? draft.nationalTeamLabel;
  const seasonValue =
    draft.seasonLabel ?? liveSeasons.find((season) => season.id === draft.seasonId)?.label ?? null;
  const scroll = captureScrollStyle(theme);

  return (
    <Screen safeBottom>
      <DrillHeader title="Data" backLabel="Tilbage" onBack={() => router.back()} />
      <ScrollView style={scroll.fill} keyboardShouldPersistTaps="handled">
        <ChoiceRow
          title={sideLabel ?? "Vælg klub eller landshold"}
          leading={sideLabel ? <Crest name={sideLabel} size="md" /> : null}
          opens
          onPress={() => setOpenPicker("club")}
        />
        {sideId ? (
          <>
            <ChoiceRow
              title={seasonValue ?? "Vælg sæson"}
              print={Boolean(seasonValue)}
              opens
              onPress={() => setOpenPicker("season")}
            />
            <ChoiceRow
              title={draft.playerName || "Vælg spiller"}
              helper={
                draft.playerName
                  ? draft.playerNumber
                    ? `Nr. ${draft.playerNumber}`
                    : null
                  : "Valgfrit"
              }
              opens
              onPress={() => setOpenPicker("player")}
            />
          </>
        ) : null}

        <Inset all="lg">
          <Text variant="heading" accessibilityRole="header">
            Type
          </Text>
        </Inset>
        {KIT_TYPES.map((value) => (
          <ChoiceRow
            key={value}
            title={KIT_TYPE_LABELS_DA[value]}
            selected={draft.kitTypeSelected && draft.kitType === value}
            onPress={() => {
              markConfirmKitTypeEdited();
              mutate((current) => selectDraftKitType(current, current.activeDraftId, value));
            }}
          />
        ))}
      </ScrollView>

      <Inset x="lg">
        <Button label="Gem" onPress={handleCommitDrill} />
      </Inset>

      <ClubPickerOverlay
        visible={openPicker === "club"}
        accessToken={accessToken}
        selectedClubId={sideId}
        initialQuery={visionSideHint ?? null}
        catalogMissHint={visionSideHint ?? null}
        onSelect={(club) => {
          markConfirmClubEdited();
          clearConfirmSeasonEdited();
          mutate((current) => setDraftCatalogSide(current, current.activeDraftId, club));
        }}
        onDismiss={() => setOpenPicker(null)}
      />

      <SeasonPickerOverlay
        visible={openPicker === "season"}
        seasons={liveSeasons}
        clubId={sideId}
        sideName={sideLabel}
        selectedId={draft.seasonId}
        loading={seasonsLoading}
        errorMessage={seasonsError}
        onSelect={(season) => {
          markConfirmSeasonEdited();
          mutate((current) =>
            setDraftSeason(current, current.activeDraftId, season.id, season.label),
          );
        }}
        onDismiss={() => setOpenPicker(null)}
      />

      <PlayerPickerOverlay
        visible={openPicker === "player"}
        accessToken={accessToken}
        clubId={sideId}
        seasonId={draft.seasonId}
        selectedId={draft.playerId}
        onSelect={(player) => {
          markConfirmPlayerEdited();
          mutate((current) =>
            setDraftPlayer(current, current.activeDraftId, {
              id: player.id,
              name: player.label,
              number: player.number,
            }),
          );
        }}
        onDismiss={() => setOpenPicker(null)}
      />
    </Screen>
  );
}
