import { useState } from "react";
import { TextInput, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { codeCells, codeFieldStyle, sanitizeCode } from "./code-field-style";
import { Text } from "./text";

export type CodeFieldProps = {
  value: string;
  onChangeValue: (value: string) => void;
  label: string;
  length?: number;
  autoFocus?: boolean;
  /** Marks every box in danger; the message is shown by the screen. */
  error?: boolean;
  /** False when the code can no longer be typed. */
  editable?: boolean;
  testID?: string;
};

export function CodeField({
  value,
  onChangeValue,
  label,
  length = 6,
  autoFocus,
  error = false,
  editable = true,
  testID,
}: CodeFieldProps) {
  const theme = useKitTheme();
  const style = codeFieldStyle(theme, { error });
  const [focused, setFocused] = useState(false);

  return (
    <View style={style.row}>
      {codeCells(value, length, focused).map((cell) => (
        <View
          key={cell.position}
          style={cell.active ? style.activeCell : style.cell}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text variant="seasonSm">{cell.digit}</Text>
        </View>
      ))}
      <TextInput
        testID={testID}
        value={value}
        onChangeText={(text) => onChangeValue(sanitizeCode(text, length))}
        editable={editable}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        autoFocus={autoFocus}
        caretHidden
        accessibilityLabel={label}
        accessibilityValue={{ text: value }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={style.input}
      />
    </View>
  );
}
