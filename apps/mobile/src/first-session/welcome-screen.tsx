import { KIT_TYPE_LABELS_DA } from "@kit/domain";
import { EXAMPLE_JERSEYS } from "@/first-session/demo";
import { examplePhoto } from "@/first-session/example-photos";
import type { DemoExampleId } from "@/first-session/session";
import {
  exampleTileLabel,
  WELCOME_BODY,
  WELCOME_HAVE_ACCOUNT_LABEL,
  WELCOME_HEADLINE_LINES,
  WELCOME_START_LABEL,
} from "@/first-session/welcome-copy";
import { Button, ExampleRail, Inset, Lockup, Screen, Stack, Text } from "@/ui";

type WelcomeScreenProps = {
  /** A jersey on the rail: shows what recognition gives, without saving anything. */
  onStartDemo: (exampleId: DemoExampleId) => void;
  /** The one way to start: the collector's own photo. */
  onStart: () => void;
  onHaveAccount: () => void;
};

export function WelcomeScreen({ onStartDemo, onStart, onHaveAccount }: WelcomeScreenProps) {
  return (
    <Screen safeBottom>
      <Stack fill gap="xxl">
        <Inset x="lg" y="xl">
          <Stack gap="md" align="start">
            <Lockup />
            <Stack>
              {WELCOME_HEADLINE_LINES.map((line) => (
                <Text key={line} variant="heroTitle" accessibilityRole="header">
                  {line}
                </Text>
              ))}
            </Stack>
            <Text variant="body" color="contentSecondary">
              {WELCOME_BODY}
            </Text>
          </Stack>
        </Inset>
        <ExampleRail
          items={EXAMPLE_JERSEYS.map((jersey) => ({
            id: jersey.id,
            source: examplePhoto(jersey.id),
            label: exampleTileLabel(
              jersey.clubLabel,
              jersey.seasonLabel,
              KIT_TYPE_LABELS_DA[jersey.type],
            ),
            testID: `welcome-${jersey.id}`,
          }))}
          onPress={(id) => {
            const jersey = EXAMPLE_JERSEYS.find((candidate) => candidate.id === id);
            if (jersey) {
              onStartDemo(jersey.id);
            }
          }}
        />
      </Stack>
      <Inset x="lg">
        <Stack gap="sm">
          <Button label={WELCOME_START_LABEL} testID="welcome-start" onPress={onStart} />
          <Button
            label={WELCOME_HAVE_ACCOUNT_LABEL}
            testID="welcome-have-account"
            variant="text"
            onPress={onHaveAccount}
          />
        </Stack>
      </Inset>
    </Screen>
  );
}
