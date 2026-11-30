import { copy } from "@/locales";
import { Button, HungUpScene, Inset, Screen, Stack, Text } from "@/ui";
import type { HungUpView } from "./hangBatch";

type HungUpScreenProps = {
  view: HungUpView;
  undoing: boolean;
  onSeeCollection: () => void;
  /** Tag flere, or back to the jerseys that are still to be done. */
  onSecondary: () => void;
  onUndo: () => void;
};

/** Board Bulk 6 · Hængt op: the saved jerseys hang up, with one way to take it all back. */
export function HungUpScreen({
  view,
  undoing,
  onSeeCollection,
  onSecondary,
  onUndo,
}: HungUpScreenProps) {
  return (
    <Screen testID="capture-hung-up" safeBottom>
      <Inset x="lg" y="xxl">
        <Stack gap="sm">
          <Stack>
            {view.titleLines.map((line) => (
              <Text key={line} variant="heroTitle" accessibilityRole="header">
                {line}
              </Text>
            ))}
          </Stack>
          {/* The total is asked for as the screen opens: its line is held so the rail stays put. */}
          <Text variant="body" color="contentSecondary">
            {view.caption ?? " "}
          </Text>
        </Stack>
      </Inset>
      <HungUpScene
        label={copy.capture.hungUp.railLabel(view.jerseys.length)}
        jerseys={view.jerseys}
      />
      <Inset x="lg" y="md">
        <Stack gap="sm">
          <Button
            label={copy.capture.hungUp.seeCollection}
            testID="hung-up-collection"
            disabled={undoing}
            onPress={onSeeCollection}
          />
          <Button
            variant="secondary"
            label={view.secondary.label}
            testID="hung-up-more"
            disabled={undoing}
            onPress={onSecondary}
          />
          <Button
            variant="text"
            label={copy.capture.hungUp.undo}
            testID="hung-up-undo"
            loading={undoing}
            onPress={onUndo}
          />
        </Stack>
      </Inset>
    </Screen>
  );
}
