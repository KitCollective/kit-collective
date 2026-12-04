import type { CatalogPickerItem } from "@kit/api-contract";
import { KIT_TYPES } from "@kit/domain";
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
import { markPath } from "@/catalog/side-mark";
import { useMarks } from "@/catalog/use-mark";
import { ClubPickerOverlay } from "@/components/club-picker-overlay";
import { PlayerPickerOverlay } from "@/components/player-picker-overlay";
import { SeasonPickerOverlay } from "@/components/season-picker-overlay";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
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
  const mark = useMarks();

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
        setSeasonsError(copy.capture.data.seasonsFailed);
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
  const sideMark = mark(markPath(draft));
  const seasonValue =
    draft.seasonLabel ?? liveSeasons.find((season) => season.id === draft.seasonId)?.label ?? null;
  const scroll = captureScrollStyle(theme);

  return (
    <Screen safeBottom>
      <DrillHeader
        title={copy.capture.data.title}
        backLabel={copy.capture.common.back}
        onBack={() => router.back()}
      />
      <ScrollView style={scroll.fill} keyboardShouldPersistTaps="handled">
        <ChoiceRow
          title={sideLabel ?? copy.capture.data.chooseSide}
          leading={
            sideLabel ? (
              <Crest uri={sideMark.uri} headers={sideMark.headers} name={sideLabel} size="md" />
            ) : null
          }
          opens
          onPress={() => setOpenPicker("club")}
        />
        {sideId ? (
          <>
            <ChoiceRow
              title={seasonValue ?? copy.capture.data.chooseSeason}
              print={Boolean(seasonValue)}
              opens
              onPress={() => setOpenPicker("season")}
            />
            <ChoiceRow
              title={draft.playerName || copy.capture.data.choosePlayer}
              helper={
                draft.playerName
                  ? draft.playerNumber
                    ? copy.capture.data.playerNumber(draft.playerNumber)
                    : null
                  : copy.capture.data.optional
              }
              opens
              onPress={() => setOpenPicker("player")}
            />
          </>
        ) : null}

        <Inset all="lg">
          <Text variant="heading" accessibilityRole="header">
            {copy.capture.data.type}
          </Text>
        </Inset>
        {KIT_TYPES.map((value) => (
          <ChoiceRow
            key={value}
            title={copy.labels.kitType[value]}
            selected={draft.kitTypeSelected && draft.kitType === value}
            onPress={() => {
              markConfirmKitTypeEdited();
              mutate((current) => selectDraftKitType(current, current.activeDraftId, value));
            }}
          />
        ))}
      </ScrollView>

      <Inset x="lg">
        <Button label={copy.capture.common.save} onPress={handleCommitDrill} />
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
        markPath={markPath(draft)}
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
