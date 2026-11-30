import {
  type AnalysisAction,
  type AnalysisStatus,
  analysisState,
} from "@/first-session/analysis-state";
import { DEMO_ROW_KEYS, type DemoRowKey } from "@/first-session/demo";
import type { VisionRows } from "@/first-session/vision-result";
import { copy } from "@/locales";
import { Button, FactLine, Inset, PhotoStage, Screen, Stack, Text } from "@/ui";

type AnalysisViewProps = {
  status: AnalysisStatus;
  photoUri: string | null;
  rows?: VisionRows;
  resolved?: DemoRowKey[];
  /** Stops the scan line once the answer is in. */
  done?: boolean;
  onAction: (action: AnalysisAction["id"]) => void;
  testID: string;
  /** Prefix of each action's testID. */
  actionTestIdPrefix: string;
};

/** The own photo, what Vision has found so far, and the ways on. */
export function AnalysisView({
  status,
  photoUri,
  rows = {},
  resolved = [],
  done = false,
  onAction,
  testID,
  actionTestIdPrefix,
}: AnalysisViewProps) {
  const state = analysisState(status);
  const failed = status === "failed";

  return (
    <Screen safeBottom>
      <Inset x="lg" y="sm" fill>
        <Stack gap="md" fill>
          <PhotoStage
            testID={testID}
            source={photoUri ? { uri: photoUri } : undefined}
            scanning={state.scanning && !done}
            failed={failed}
            label={copy.firstSession.analysing.titleAndBody(state.title, state.body)}
          />
          {failed ? (
            <Stack gap="sm">
              <Text variant="title" accessibilityRole="alert">
                {state.title}
              </Text>
              <Text variant="body" color="contentSecondary">
                {state.body}
              </Text>
            </Stack>
          ) : (
            <>
              <Stack>
                {DEMO_ROW_KEYS.map((row, index) => (
                  <FactLine
                    key={row}
                    label={copy.firstSession.demo.rows[row]}
                    value={resolved.includes(row) ? rows[row] : undefined}
                    variant={row === "season" ? "season" : row === "club" ? "title" : "label"}
                    last={index === DEMO_ROW_KEYS.length - 1}
                  />
                ))}
              </Stack>
              <Text variant="caption" color="contentSecondary" align="center">
                {copy.firstSession.analysing.titleAndBody(state.title, state.body)}
              </Text>
            </>
          )}
          <Stack gap="sm">
            {state.actions.map((action) => (
              <Button
                key={action.id}
                label={action.label}
                testID={`${actionTestIdPrefix}-${action.id}`}
                variant={action.variant}
                onPress={() => onAction(action.id)}
              />
            ))}
          </Stack>
        </Stack>
      </Inset>
    </Screen>
  );
}
