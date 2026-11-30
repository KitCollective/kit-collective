import { Text as NativeText, TextInput, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { amountFieldStyle, amountLabel, sanitizeAmount } from "./amount-field-style";
import { Text } from "./text";

export type AmountFieldProps = {
  value: string;
  onChangeValue: (value: string) => void;
  label: string;
  /** The currency as written, from the locale. */
  unit: string;
  autoFocus?: boolean;
  testID?: string;
};

export function AmountField({
  value,
  onChangeValue,
  label,
  unit,
  autoFocus,
  testID,
}: AmountFieldProps) {
  const theme = useKitTheme();
  const fontsEnabled = useKitFontsEnabled();
  const style = amountFieldStyle(theme);

  return (
    <View style={style.container}>
      <Text variant="caption" color="contentSecondary">
        {label}
      </Text>
      <View style={style.line}>
        <View style={style.box}>
          <NativeText
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            numberOfLines={1}
            style={[style.sizer, !fontsEnabled && { fontFamily: undefined }]}
          >
            {value || "0"}
          </NativeText>
          <TextInput
            testID={testID}
            value={value}
            onChangeText={(text) => onChangeValue(sanitizeAmount(text))}
            keyboardType="number-pad"
            autoFocus={autoFocus}
            accessibilityLabel={amountLabel(label, value, unit)}
            placeholder="0"
            placeholderTextColor={style.placeholderColor}
            style={[style.input, !fontsEnabled && { fontFamily: undefined }]}
          />
        </View>
        <Text variant="seasonSm" color="contentSecondary">
          {unit}
        </Text>
      </View>
    </View>
  );
}
