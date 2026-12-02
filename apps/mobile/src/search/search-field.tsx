import { useRef, useState } from "react";
import { TextInput, type TextInputInstance, type TextInputProps, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { Icon, IconButton } from "@/ui";
import { searchFieldStyle } from "./search-field-style";

type SearchFieldProps = Pick<TextInputProps, "onFocus" | "onBlur"> & {
  value: string;
  onChangeText: (value: string) => void;
  onClear: () => void;
};

/**
 * The Søg field (docs/design-system.md → Søg home and typeahead). Back replaces the search icon
 * in focus and while the field holds a query; it blurs and clears the field.
 */
export function SearchField({ value, onChangeText, onClear, onFocus, onBlur }: SearchFieldProps) {
  const theme = useKitTheme();
  const fontsEnabled = useKitFontsEnabled();
  const inputRef = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState(false);
  const active = focused || Boolean(value);
  const style = searchFieldStyle(theme, { active });

  return (
    <View testID="search-field-discover" style={style.field}>
      {active ? (
        <IconButton
          testID="search-back"
          icon="chevron-back"
          label={copy.search.back}
          onPress={() => {
            inputRef.current?.blur();
            onClear();
          }}
        />
      ) : (
        <Icon name="search" />
      )}
      <TextInput
        ref={inputRef}
        testID="search-input"
        style={[style.input, !fontsEnabled && { fontFamily: undefined }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={copy.search.placeholder}
        placeholderTextColor={style.placeholderColor}
        accessibilityLabel={copy.search.title}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
      />
      {value ? (
        <IconButton
          testID="search-clear"
          icon="close"
          label={copy.search.clear}
          onPress={onClear}
        />
      ) : null}
    </View>
  );
}
