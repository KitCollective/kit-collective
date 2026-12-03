import type { JerseyCondition } from "@kit/domain";
import { View } from "react-native";
import type { PrepareView } from "@/capture/preparePhotos";
import { SortingConditionPanel } from "@/capture/sorting-condition-panel";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { IconButton, Inline, Inset, PhotoDeck, ProgressBar, Screen, Stack, Text } from "@/ui";

type PrepareScreenProps = {
  view: PrepareView;
  condition: JerseyCondition | null;
  questionClosed: boolean;
  onCondition: (condition: JerseyCondition) => void;
  onCloseQuestion: () => void;
  /** None while the photos become a session: that moment cannot be left halfway. */
  onClose?: () => void;
};

/**
 * Board Bulk 1½ · Gør fotos klar: the picked photos are made smaller and sent to Vision. Each
 * ready photo is laid on the deck, and the condition question can be answered meanwhile.
 */
export function PrepareScreen({
  view,
  condition,
  questionClosed,
  onCondition,
  onCloseQuestion,
  onClose,
}: PrepareScreenProps) {
  const theme = useKitTheme();
  return (
    <Screen testID="capture-prepare" safeBottom={questionClosed}>
      <Inset x="lg">
        <Inline justify="between" align="center">
          {onClose ? (
            <IconButton
              variant="soft"
              icon="close"
              label={copy.capture.common.close}
              testID="prepare-close"
              onPress={onClose}
            />
          ) : (
            // Keeps the title where it is when the close button comes back.
            <View style={{ minHeight: theme.size.hitTarget }} />
          )}
        </Inline>
      </Inset>
      <Inset x="lg">
        <Stack gap="md">
          <Text variant="screenTitleSm" accessibilityRole="header" numberOfLines={2}>
            {view.title}
          </Text>
          <Stack gap="xs" testID="prepare-progress">
            <ProgressBar
              done={view.done}
              total={view.total}
              label={copy.capture.prepare.progressLabel}
            />
            <Inline justify="between" align="start" gap="sm" wrap>
              <Text variant="caption" color="contentSecondary">
                {copy.capture.prepare.caption}
              </Text>
              <Text variant="caption" color="contentSecondary" testID="prepare-counter">
                {view.counter}
              </Text>
            </Inline>
          </Stack>
        </Stack>
      </Inset>
      <Inset x="lg" fill>
        <Stack fill gap="xl" align="center" justify="center">
          <PhotoDeck
            testID="prepare-deck"
            uris={view.deck}
            before={Math.max(0, view.done - view.deck.length)}
          />
          {questionClosed ? null : (
            <Text variant="label" align="center">
              {copy.capture.prepare.answerMeanwhile}
            </Text>
          )}
        </Stack>
      </Inset>
      {questionClosed ? null : (
        <SortingConditionPanel
          analyzing
          condition={condition}
          onCondition={onCondition}
          onClose={onCloseQuestion}
        />
      )}
    </Screen>
  );
}
