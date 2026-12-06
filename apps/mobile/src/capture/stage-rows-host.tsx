import type { JerseyCondition, JerseySize } from "@kit/domain";
import { useRouter } from "expo-router";
import { useState } from "react";
import Animated, { cubicBezier } from "react-native-reanimated";
import { useAuth } from "@/auth/AuthProvider";
import {
  selectDraftCondition,
  selectDraftKitType,
  selectDraftSize,
  setDraftCatalogSide,
} from "@/capture/captureSession";
import type { CaptureSessionMutator } from "@/capture/captureSessionTypes";
import { answerDraftSeason } from "@/capture/seasonCheck";
import { rowActionPlace, type StageRowAction, type StageRowPick } from "@/capture/stage-rows-model";
import type { StageTiming } from "@/capture/stageBeats";
import type { CatalogPickerRow } from "@/catalog/catalogPickerRow";
import { ClubPickerOverlay } from "@/components/club-picker-overlay";
import { useKitTheme } from "@/kit-theme";
import { Button, Inset, Stack } from "@/ui";

/**
 * What a row's suggestion or pill does: answer in place, open the club picker over the rows, or
 * open the place that answers it. `sidePicker` names the jersey whose side is being picked.
 */
export function useStageRowActions({
  sessionId,
  mutate,
}: {
  sessionId: string | null;
  mutate: CaptureSessionMutator;
}) {
  const router = useRouter();
  const [sidePickerKey, setSidePickerKey] = useState<string | null>(null);
  const sidePicker = {
    draftKey: sidePickerKey,
    onSelect: (club: CatalogPickerRow) => {
      if (sidePickerKey) {
        mutate((current) => setDraftCatalogSide(current, sidePickerKey, club));
      }
    },
    onDismiss: () => setSidePickerKey(null),
  };
  const actions = {
    onSuggestion: (key: string, pick: StageRowPick) => {
      if (pick.kind === "season") {
        const { id, label } = pick.option;
        mutate((current) => answerDraftSeason(current, key, { id, label }));
      } else {
        mutate((current) => selectDraftKitType(current, key, pick.option.id));
      }
    },
    onAction: (key: string, action: Exclude<StageRowAction, "details">) => {
      const place = rowActionPlace(action);
      if (place.kind === "sidePicker") {
        setSidePickerKey(key);
      } else if (sessionId) {
        router.push({ pathname: place.pathname, params: { sessionId, draftId: key } });
      }
    },
    onSize: (key: string, size: JerseySize) =>
      mutate((current) => selectDraftSize(current, key, size)),
    onCondition: (key: string, condition: JerseyCondition) =>
      mutate((current) => selectDraftCondition(current, key, condition)),
    onLoose: () => {
      if (sessionId) {
        router.push({ pathname: "/(capture)/unassigned", params: { sessionId } });
      }
    },
  };
  return { actions, sidePicker };
}

/** "Vælg hold" from a row: the club picker over the stage, seeded with what Vision read. */
export function StageSidePicker({
  draftKey,
  hint,
  onSelect,
  onDismiss,
}: {
  draftKey: string | null;
  hint: string | null;
  onSelect: (club: CatalogPickerRow) => void;
  onDismiss: () => void;
}) {
  const { accessToken } = useAuth();
  return (
    <ClubPickerOverlay
      visible={draftKey !== null}
      accessToken={accessToken}
      selectedClubId={null}
      initialQuery={hint}
      catalogMissHint={hint}
      onSelect={onSelect}
      onDismiss={onDismiss}
    />
  );
}

/**
 * The bottom of beat 4: primary "Hæng N trøjer op" (the jerseys that can be saved) and quiet
 * "Fortsæt i baggrunden". It rises once the rows have formed.
 */
export function StageRowsDock({
  label,
  enabled,
  hanging,
  appearAt,
  timing,
  onHang,
  backgroundLabel,
  onBackground,
}: {
  label: string;
  /** "Gå ud – vi giver besked" while a push is still to come, else "Fortsæt i baggrunden". */
  backgroundLabel: string;
  enabled: boolean;
  hanging: boolean;
  /** Ms from the rows' start. */
  appearAt: number;
  timing: StageTiming;
  onHang: () => void;
  onBackground: () => void;
}) {
  const theme = useKitTheme();
  const rise = timing.reduced
    ? null
    : {
        animationName: {
          from: { opacity: 0, transform: [{ translateY: theme.space.lg }] },
        },
        animationDuration: theme.motion.duration.base,
        animationDelay: appearAt,
        animationFillMode: "backwards" as const,
        animationTimingFunction: cubicBezier(...theme.motion.easing.out),
      };
  return (
    <Animated.View style={rise}>
      <Inset x="lg" y="sm">
        <Stack gap="xs">
          <Button
            label={label}
            testID="stage-hang"
            disabled={!enabled}
            loading={hanging}
            onPress={onHang}
          />
          <Button
            variant="text"
            label={backgroundLabel}
            testID="stage-background"
            onPress={onBackground}
          />
        </Stack>
      </Inset>
    </Animated.View>
  );
}
