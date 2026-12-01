import { Image, type ImageSourcePropType, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { jerseyRailStripStyle } from "./jersey-rail-style";
import { Pressable } from "./pressable";
import { Skeleton } from "./skeleton";

type Slice = {
  id: string;
  /** The first photo; a jersey without one hangs as a plain slice. */
  source?: ImageSourcePropType;
  /** Spoken name of the jersey. */
  label: string;
  onPress: () => void;
  testID?: string;
};

export type JerseyRailProps = {
  /** No heading, none expanded, no grouping. */
  variant: "strip";
  testID?: string;
} & ({ loading: true } | { loading?: false; slices: Slice[] });

const PLACES = [0, 1, 2, 3, 4];

export function JerseyRail(props: JerseyRailProps) {
  const style = jerseyRailStripStyle(useKitTheme());

  return (
    <View testID={props.testID}>
      <View style={style.rail} />
      <View style={style.row}>
        {PLACES.map((place) => {
          if (props.loading) {
            return (
              <View key={place} style={style.place}>
                <Skeleton shape="slice" />
              </View>
            );
          }
          const slice = props.slices[place];
          return (
            <View key={slice?.id ?? place} style={style.place}>
              {slice ? (
                <Pressable
                  testID={slice.testID}
                  accessibilityLabel={slice.label}
                  onPress={slice.onPress}
                >
                  <View style={style.slice}>
                    {slice.source ? (
                      <Image source={slice.source} resizeMode="cover" style={style.photo} />
                    ) : null}
                  </View>
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}
