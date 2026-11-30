import { useState } from "react";
import { TextInput, type TextInputProps, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { Icon } from "./icon";
import { Text } from "./text";
import { textFieldStyle } from "./text-field-style";

export type TextFieldProps = Pick<
  TextInputProps,
  | "keyboardType"
  | "autoCapitalize"
  | "autoCorrect"
  | "autoComplete"
  | "textContentType"
  | "autoFocus"
  | "maxLength"
  | "returnKeyType"
  | "onSubmitEditing"
  | "secureTextEntry"
> & {
  value: string;
  onChangeText: (value: string) => void;
  /** The field's name. Shown by the sheet or row around it, spoken here. */
  label: string;
  placeholder?: string;
  /** Shown below the field, in danger. */
  error?: string;
  /** Shown below the field with a check, e.g. a free username. */
  confirmation?: string;
  multiline?: boolean;
  testID?: string;
};

export function TextField({
  value,
  onChangeText,
  label,
  placeholder,
  error,
  confirmation,
  multiline = false,
  testID,
  ...input
}: TextFieldProps) {
  const theme = useKitTheme();
  const fontsEnabled = useKitFontsEnabled();
  const [focused, setFocused] = useState(false);
  const style = textFieldStyle(theme, { focused, error: Boolean(error), multiline });
  const message = error ?? confirmation;
  const tone = error ? "danger" : "success";

  return (
    <View style={style.container}>
      <View style={style.box}>
        <TextInput
          {...input}
          testID={testID}
          value={value}
          onChangeText={onChangeText}
          accessibilityLabel={label}
          accessibilityHint={error}
          placeholder={placeholder}
          placeholderTextColor={style.placeholderColor}
          multiline={multiline}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[style.input, !fontsEnabled && { fontFamily: undefined }]}
        />
      </View>
      {message ? (
        <View style={style.status} accessibilityLiveRegion="polite">
          <Icon name={error ? "alert-circle" : "checkmark"} size="sm" color={tone} />
          <Text
            variant="caption"
            color={tone}
            testID={testID ? `${testID}-${error ? "error" : "confirmation"}` : undefined}
          >
            {message}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
