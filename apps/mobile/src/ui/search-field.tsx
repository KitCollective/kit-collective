import { TextInput, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { Icon } from "./icon";
import { IconButton } from "./icon-button";
import { searchFieldStyle } from "./search-field-style";

export type SearchFieldProps = {
  value: string;
  onChangeText: (value: string) => void;
  /** Shown while empty and spoken as the field's name. */
  placeholder: string;
  /** Spoken name of the clear button, from the locale. */
  clearLabel: string;
  testID?: string;
};

export function SearchField({
  value,
  onChangeText,
  placeholder,
  clearLabel,
  testID,
}: SearchFieldProps) {
  const theme = useKitTheme();
  const fontsEnabled = useKitFontsEnabled();
  const style = searchFieldStyle(theme);

  return (
    <View style={style.box}>
      <Icon name="search" size="sm" color="contentSecondary" />
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        placeholderTextColor={style.placeholderColor}
        autoCorrect={false}
        returnKeyType="search"
        style={[style.input, !fontsEnabled && { fontFamily: undefined }]}
      />
      {value ? (
        <IconButton icon="close-circle" label={clearLabel} onPress={() => onChangeText("")} />
      ) : null}
    </View>
  );
}
