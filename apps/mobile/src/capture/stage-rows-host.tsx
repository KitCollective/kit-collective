import type { JerseyCondition, JerseySize } from "@kit/domain";
import { useRouter } from "expo-router";
import Animated, { cubicBezier } from "react-native-reanimated";
import {
  selectDraftCondition,
  selectDraftKitType,
  selectDraftSize,
  setActiveDraft,
} from "@/capture/captureSession";
import type { CaptureSessionMutator } from "@/capture/captureSessionTypes";
import { answerDraftSeason } from "@/capture/seasonCheck";
import type { StageRowAction, StageRowPick } from "@/capture/stage-rows-model";
import type { StageTiming } from "@/capture/stageBeats";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, Inset, Stack } from "@/ui";

/** What a row's suggestion or pill does: answer in place, or open the place that answers it. */
export function useStageRowActions({
  sessionId,
  mutate,
}: {
  sessionId: string | null;
  mutate: CaptureSessionMutator;
}) {
  const router = useRouter();
  const open = (
    pathname: "/(capture)/check" | "/(capture)/piles" | "/(capture)/confirm",
    draftId: string,
  ) => {
    if (sessionId) {
      router.push({ pathname, params: { sessionId, draftId } });
    }
  };
  return {
    onSuggestion: (key: string, pick: StageRowPick) => {
      if (pick.kind === "season") {
        const { id, label } = pick.option;
        mutate((current) => answerDraftSeason(current, key, { id, label }));
      } else {
        mutate((current) => selectDraftKitType(current, key, pick.option.id));
      }
    },
    onAction: (key: string, action: Exclude<StageRowAction, "details">) => {
      if (action === "season") {
        open("/(capture)/check", key);
      } else if (action === "piles") {
        open("/(capture)/piles", key);
      } else {
        mutate((current) => setActiveDraft(current, key));
        open("/(capture)/confirm", key);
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
  onBackground,
}: {
  label: string;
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
            label={copy.capture.stage.continueInBackground}
            testID="stage-background"
            onPress={onBackground}
          />
        </Stack>
      </Inset>
    </Animated.View>
  );
}
