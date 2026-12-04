import { selectDraftCondition, selectDraftSize } from "@/capture/captureSession";
import type { CaptureJerseyDraft, CaptureSessionMutator } from "@/capture/captureSessionTypes";
import { JerseyConditionScale } from "@/jersey-detail/jersey-condition-scale";
import { copy } from "@/locales";
import { Inset, Stack, Text } from "@/ui";
import { SizeSegment } from "@/ui/size-segment";

type ConfirmSizeConditionProps = {
  draft: CaptureJerseyDraft;
  mutate: CaptureSessionMutator;
};

/**
 * Størrelse as one segmented row and Stand as the star ConditionScale. Size may arrive
 * pre-selected (last saved size); condition never does.
 */
export function ConfirmSizeCondition({ draft, mutate }: ConfirmSizeConditionProps) {
  return (
    <Inset x="lg">
      <Stack gap="lg">
        <Stack gap="sm">
          <Text variant="headingSm">{copy.capture.details.size}</Text>
          <SizeSegment
            label={copy.capture.details.size}
            testIDPrefix="detail-size"
            value={draft.sizeSelected && draft.size ? draft.size : null}
            onChange={(size) => {
              mutate((current) => selectDraftSize(current, current.activeDraftId, size));
            }}
          />
        </Stack>

        <Stack gap="sm">
          <Text variant="headingSm">{copy.jerseyDetail.condition.title}</Text>
          <JerseyConditionScale
            testID="condition-scale"
            value={draft.conditionSelected ? draft.condition : null}
            onChange={(value) => {
              mutate((current) => selectDraftCondition(current, current.activeDraftId, value));
            }}
          />
        </Stack>
      </Stack>
    </Inset>
  );
}
