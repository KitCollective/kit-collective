import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { filteredEmptyStyle } from "@/collection/filtered-empty-style";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, Text } from "@/ui";

type FilteredEmptyProps = {
  title: string;
  onClear: () => void;
};

const HANGER = "M45 32V23c-5-1-8-4-8-9a8 8 0 0 1 16 0M45 32 2 61h86z";

export function FilteredEmpty({ title, onClear }: FilteredEmptyProps) {
  const theme = useKitTheme();
  const style = filteredEmptyStyle(theme);

  return (
    <View testID="collection-no-result" style={style.container}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={style.art}
      >
        <View style={style.rail} />
        <View style={style.hanger}>
          <Svg
            width={theme.space.xxxl * 2}
            height={theme.space.xxxl + theme.space.lg}
            viewBox="0 0 90 64"
          >
            <Path
              d={HANGER}
              fill="none"
              stroke={style.hangerColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      </View>
      <View style={style.copy}>
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
        <Button
          variant="secondary"
          label={copy.collection.noResult.showAll}
          testID="collection-show-all"
          onPress={onClear}
        />
      </View>
    </View>
  );
}
