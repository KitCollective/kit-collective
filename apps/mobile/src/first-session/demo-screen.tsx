import { useEffect, useState } from "react";
import {
  DEMO_MEASURED_SECONDS,
  DEMO_ROW_KEYS,
  type DemoRowKey,
  demoResolvedRows,
  demoRowValue,
  demoSecondsLabel,
  demoTimeline,
  type ExampleJersey,
} from "@/first-session/demo";
import { examplePhoto } from "@/first-session/example-photos";
import { motionGate } from "@/first-session/motion-gate";
import { copy } from "@/locales";
import { useReduceMotionSetting } from "@/theme/use-reduce-motion";
import { Button, FactLine, Inset, PhotoStage, Screen, Stack, Text } from "@/ui";

type DemoScreenProps = {
  example: ExampleJersey;
  /** Opens the door. The demo itself never signs anyone in or calls the network. */
  onStart: () => void;
  onTryAnother: () => void;
};

/**
 * Try-it demo: the tapped jersey, a scan line over it, then club, season and
 * type resolve one row at a time. A fixed local result: no Vision call, no network.
 */
export function DemoScreen(props: DemoScreenProps) {
  const gate = motionGate(useReduceMotionSetting());

  if (!gate.ready) {
    return <Screen>{null}</Screen>;
  }
  return <DemoBody {...props} reduceMotion={gate.reduceMotion} />;
}

function DemoBody({
  example,
  onStart,
  onTryAnother,
  reduceMotion,
}: DemoScreenProps & { reduceMotion: boolean }) {
  const [resolved, setResolved] = useState<DemoRowKey[]>([]);

  useEffect(() => {
    setResolved([]);
    const timeline = demoTimeline(reduceMotion);
    const timers = timeline.rowAtMs.map((at) =>
      setTimeout(() => setResolved(demoResolvedRows(timeline, at)), at),
    );
    return () => timers.forEach(clearTimeout);
  }, [reduceMotion]);

  const secondsLabel = demoSecondsLabel(DEMO_MEASURED_SECONDS);

  return (
    <Screen safeBottom>
      <Inset x="lg" y="sm" fill>
        <Stack gap="md" fill>
          <PhotoStage
            testID="demo-stage"
            source={examplePhoto(example.id)}
            // One pass: the line goes when the first row lands.
            scanning={resolved.length === 0}
            label={`${copy.firstSession.demo.club} ${example.seasonLabel}`}
          />
          <Stack>
            {DEMO_ROW_KEYS.map((row, index) => (
              <FactLine
                key={row}
                label={copy.firstSession.demo.rows[row]}
                value={resolved.includes(row) ? demoRowValue(example, row) : undefined}
                variant={row === "season" ? "season" : row === "club" ? "title" : "label"}
                last={index === DEMO_ROW_KEYS.length - 1}
              />
            ))}
          </Stack>
          <Text variant="caption" color="contentSecondary" align="center">
            {secondsLabel
              ? copy.firstSession.demo.exampleMarkWithTime(secondsLabel)
              : copy.firstSession.demo.exampleMark}
          </Text>
          <Stack gap="xs">
            <Button label={copy.firstSession.demo.start} testID="demo-start" onPress={onStart} />
            <Button
              label={copy.firstSession.demo.another}
              testID="demo-another"
              variant="text"
              onPress={onTryAnother}
            />
          </Stack>
        </Stack>
      </Inset>
    </Screen>
  );
}
