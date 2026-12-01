import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Icon, Pressable, Text } from "@/ui";
import { profileStyle } from "./profile-style";

/** The jersey count under the rail, and the way to see the collection as others do. */
export function RailCount({ count, onSeeAsOthers }: { count: number; onSeeAsOthers: () => void }) {
  const style = profileStyle(useKitTheme());
  const words = copy.profile.front.onRail(count);

  return (
    <View style={style.railCount}>
      <View style={style.railCountText} accessible accessibilityLabel={`${count} ${words}`}>
        <Text variant="seasonMd">{count}</Text>
        <Text variant="body">{words}</Text>
      </View>
      <View style={style.shrinks}>
        <Pressable
          testID="profile-see-as-others"
          accessibilityLabel={copy.profile.seeAsOthers}
          onPress={onSeeAsOthers}
        >
          <View style={style.textAction}>
            <View style={style.shrinks}>
              <Text variant="label">{copy.profile.seeAsOthers}</Text>
            </View>
            <Icon name="chevron-forward" size="sm" />
          </View>
        </Pressable>
      </View>
    </View>
  );
}
