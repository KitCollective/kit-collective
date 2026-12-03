import type { JerseyCondition } from "@kit/domain";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import Animated, { Easing, LinearTransition } from "react-native-reanimated";
import { captureScrollStyle } from "@/capture/capture-style";
import type { LandingMode } from "@/capture/landingQueue";
import { SortingConditionPanel } from "@/capture/sorting-condition-panel";
import type { SortingView } from "@/capture/sortingPiles";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { useSortingNotice } from "@/notify/use-sorting-notice";
import {
  Button,
  IconButton,
  Inline,
  Inset,
  LandingJersey,
  PileRow,
  ProgressBar,
  Screen,
  SortingDeck,
  Stack,
  Text,
} from "@/ui";
import { sortingStageStyle } from "@/ui/sorting-stage-style";

type SortingScreenProps = {
  view: SortingView;
  /** How the jersey in `view.landing` travels; none while nothing is on its way. */
  landingMode: Exclude<LandingMode, "instant"> | null;
  /** The jersey on its way has reached the list. */
  onLanded: (draftId: string) => void;
  analyzing: boolean;
  /** Vision has the photos, so the app can be closed. */
  accepted: boolean;
  condition: JerseyCondition | null;
  questionClosed: boolean;
  onCondition: (condition: JerseyCondition) => void;
  /** The question is answered with a finger, or left. */
  onCloseQuestion: () => void;
  onSortByHand: () => void;
  onClose: () => void;
};

/**
 * Storyboard "Fra bunke til trøjer" (on boards Bulk 2 v2): every photo in one deck while Vision
 * reads, each found jersey leaves the deck and lands at the top of the list, and one question
 * fills the wait.
 */
export function SortingScreen({
  view,
  landingMode,
  onLanded,
  analyzing,
  accepted,
  condition,
  questionClosed,
  onCondition,
  onCloseQuestion,
  onSortByHand,
  onClose,
}: SortingScreenProps) {
  const theme = useKitTheme();
  const scroll = captureScrollStyle(theme);
  const stage = sortingStageStyle(theme);
  const { notice, turnOn } = useSortingNotice();
  const [stageWidth, setStageWidth] = useState(0);
  const landing = view.landing;
  // A new row at the top moves the rows under it down in one glide, not a jump.
  const rowsMove = theme.motion.reduced
    ? undefined
    : LinearTransition.duration(theme.motion.duration.base).easing(
        Easing.bezier(...theme.motion.easing.out),
      );

  return (
    <Screen testID="capture-sorting" safeBottom={questionClosed}>
      <Inset x="lg">
        <Inline justify="between" align="center">
          <IconButton
            variant="soft"
            icon="close"
            label={copy.capture.common.close}
            testID="overview-close"
            onPress={onClose}
          />
          {analyzing ? (
            <Button
              size="compact"
              icon="hand-left-outline"
              label={copy.capture.sorting.byHandShort}
              testID="overview-tertiary"
              onPress={onSortByHand}
            />
          ) : null}
        </Inline>
      </Inset>
      <Inset x="lg">
        <Stack gap="md">
          <Text variant="screenTitleSm" accessibilityRole="header" numberOfLines={2}>
            {view.title}
          </Text>
          <Stack gap="xs" testID="overview-progress">
            <ProgressBar
              done={view.placed}
              total={view.total}
              label={copy.capture.sorting.progressLabel}
            />
            <Inline justify="between" align="start" gap="sm" wrap>
              <Text variant="caption" color="contentSecondary" testID="sorting-line">
                {view.line}
              </Text>
              <Text variant="caption" color="contentSecondary">
                {view.counter}
              </Text>
            </Inline>
          </Stack>
          {analyzing && notice === "offer" ? (
            <Inline>
              <Button
                size="compact"
                icon="notifications-outline"
                label={copy.capture.sorting.askForNotice}
                testID="sorting-ask-notice"
                onPress={turnOn}
              />
            </Inline>
          ) : null}
          {analyzing && accepted && notice === "on" ? (
            <Text variant="caption" color="contentSecondary" testID="sorting-can-close">
              {copy.capture.sorting.canClose}
            </Text>
          ) : null}
        </Stack>
      </Inset>
      <View style={scroll.fill} onLayout={(event) => setStageWidth(event.nativeEvent.layout.width)}>
        {view.deck.length > 0 || landing ? <View style={stage.slot} /> : null}
        <ScrollView style={scroll.fill} contentContainerStyle={scroll.content}>
          <Inset x="lg">
            {view.piles.map((pile, index) => (
              <Animated.View key={pile.draftId} layout={rowsMove}>
                <PileRow
                  testID={`sorting-pile-${index}`}
                  title={pile.title}
                  meta={pile.meta}
                  season={pile.season}
                  seasonPending={pile.seasonPending}
                  crestName={pile.crestName}
                  reading={pile.reading}
                  asks={pile.asks}
                  photoUris={pile.photoUris}
                />
              </Animated.View>
            ))}
          </Inset>
        </ScrollView>
        {stageWidth > 0 && view.deck.length > 0 ? (
          <SortingDeck
            uris={view.deck}
            small={view.piles.length > 0 || landing !== null}
            riffling={landing === null}
            stageWidth={stageWidth}
          />
        ) : null}
        {stageWidth > 0 && landing && landingMode ? (
          <LandingJersey
            key={landing.draftId}
            mode={landingMode}
            title={landing.title}
            meta={landing.meta}
            season={landing.season}
            seasonPending={landing.seasonPending}
            crestName={landing.crestName}
            reading={landing.reading}
            asks={landing.asks}
            photoUris={landing.photoUris}
            stageWidth={stageWidth}
            onLanded={() => onLanded(landing.draftId)}
          />
        ) : null}
      </View>
      {questionClosed ? null : (
        <SortingConditionPanel
          analyzing={analyzing}
          condition={condition}
          onCondition={onCondition}
          onClose={onCloseQuestion}
        />
      )}
    </Screen>
  );
}
