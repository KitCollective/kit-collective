import type { ReactNode } from "react";
import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { Button } from "./button";
import { questionPanelStyle } from "./question-panel-style";
import { Text } from "./text";
import { useLargeText } from "./use-large-text";

export type QuestionPanelProps = {
  question: string;
  /** Leaves the question; left out while there is nothing to leave it with. */
  close?: { label: string; onPress: () => void; testID?: string };
  children: ReactNode;
  testID?: string;
};

/** A question asked at the foot of a screen while something else goes on above it. */
export function QuestionPanel({ question, close, children, testID }: QuestionPanelProps) {
  const theme = useKitTheme();
  const insets = useStableSafeAreaInsets();
  const { largeText } = useLargeText();
  const style = questionPanelStyle(theme, { bottomInset: insets.bottom, largeText });

  return (
    <View testID={testID} style={style.panel}>
      <View style={style.heading}>
        <View style={style.question}>
          <Text variant="heading" accessibilityRole="header">
            {question}
          </Text>
        </View>
        {close ? (
          <Button
            size="compact"
            label={close.label}
            onPress={close.onPress}
            testID={close.testID}
          />
        ) : null}
      </View>
      {children}
    </View>
  );
}
