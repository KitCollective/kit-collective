import { Pressable as NativePressable, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Icon, Text } from "@/ui";
import { helpStyle } from "./profile-style";

/** A question that unfolds its answer in place. */
export function HelpQuestionRow({
  question,
  answer,
  open,
  onToggle,
  testID,
}: {
  question: string;
  answer: string;
  open: boolean;
  onToggle: () => void;
  testID?: string;
}) {
  const style = helpStyle(useKitTheme());

  return (
    <View style={style.item}>
      <NativePressable
        testID={testID}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={question}
        onPress={onToggle}
        style={style.question}
      >
        <View style={style.questionText}>
          <Text variant={open ? "label" : "body"}>{question}</Text>
        </View>
        <Icon name={open ? "chevron-up" : "chevron-down"} size="sm" color="contentSecondary" />
      </NativePressable>
      {open ? (
        <View style={style.answer}>
          <Text variant="body" color="contentSecondary">
            {answer}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
