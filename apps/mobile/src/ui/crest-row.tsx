import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Crest } from "./crest";
import { crestRowStyle } from "./crest-row-style";
import { Pressable } from "./pressable";
import { Text } from "./text";

type RowCrest = {
  key: string;
  /** The side's name, for the text fallback of a missing mark. */
  name: string;
  uri?: string;
  headers?: Record<string, string>;
  /** Spoken name of the crest, from the locale. */
  label: string;
  onPress: () => void;
  testID?: string;
};

export type CrestRowProps = {
  /** At most five. */
  crests: RowCrest[];
  /** "+n" for the sides that have no place. */
  more?: { text: string; label: string; onPress: () => void; testID?: string };
  testID?: string;
};

const PLACES = [0, 1, 2, 3, 4];

/** Shows what is collected. It is not a filter and has no selected state. */
export function CrestRow({ crests, more, testID }: CrestRowProps) {
  const style = crestRowStyle(useKitTheme());

  return (
    <View testID={testID} style={style.row}>
      {PLACES.map((place) => {
        const crest = crests[place];
        // An empty place is kept, so fewer than five crests start at the left.
        return crest ? (
          <Pressable
            key={crest.key}
            testID={crest.testID}
            accessibilityLabel={crest.label}
            onPress={crest.onPress}
          >
            <View style={style.place}>
              <Crest name={crest.name} uri={crest.uri} headers={crest.headers} size="lg" plate />
            </View>
          </Pressable>
        ) : (
          <View key={place} style={style.place} />
        );
      })}
      {more ? (
        <Pressable testID={more.testID} accessibilityLabel={more.label} onPress={more.onPress}>
          <View style={style.place}>
            <Text variant="label" color="contentSecondary">
              {more.text}
            </Text>
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}
