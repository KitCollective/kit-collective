import type { JerseyCondition } from "@kit/domain";
import type { PrepareView } from "@/capture/preparePhotos";
import { SortingConditionPanel } from "@/capture/sorting-condition-panel";
import { StageHeader } from "@/capture/stage-header";
import { copy } from "@/locales";
import { Inset, PhotoDeck, Screen, Stack, Text } from "@/ui";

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
  return (
    <Screen testID="capture-prepare" safeBottom={questionClosed}>
      {/*
        Leaving here does not keep the preparing going (the overview parks the session, the picker
        drops the export), so back is "Luk", not "Fortsæt i baggrunden".
      */}
      <StageHeader
        step={{ beat: "prepare", done: view.done, total: view.total }}
        working={false}
        title={view.title}
        line={copy.capture.prepare.caption}
        counter={view.counter}
        progressLabel={copy.capture.prepare.progressLabel}
        onBack={onClose}
        backTestID="prepare-close"
        testID="prepare-progress"
        counterTestID="prepare-counter"
      />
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
