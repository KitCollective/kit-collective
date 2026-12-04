import { View } from "react-native";
import { resolvePhotoUrl } from "@/api/collection";
import { useKitTheme } from "@/kit-theme";
import { SwipeLockedScrollView } from "@/navigation/place-swipe-lock";
import { Crest, Pressable, Text } from "@/ui";
import { useLargeText } from "@/ui/use-large-text";
import type { SearchTeam } from "./search-view-model";
import { teamRowStyle } from "./team-row-style";

export function TeamRow({
  teams,
  headers,
  onOpen,
}: {
  teams: SearchTeam[];
  headers?: Record<string, string>;
  onOpen: (href: string) => void;
}) {
  const { largeText } = useLargeText();
  const style = teamRowStyle(useKitTheme(), { largeText });

  const items = teams.map((team) => (
    <Pressable
      key={team.key}
      testID={`search-team-${team.key}`}
      accessibilityLabel={team.label}
      onPress={() => onOpen(team.href)}
    >
      <View style={style.team}>
        <Crest
          uri={team.crestPath ? resolvePhotoUrl(team.crestPath) : null}
          headers={headers}
          name={team.label}
          size="xl"
          plate
        />
        <View style={style.name}>
          <Text variant="caption" align={largeText ? "left" : "center"} numberOfLines={2}>
            {team.label}
          </Text>
        </View>
      </View>
    </Pressable>
  ));

  // With large text a name does not fit under a crest: the teams become a list, name beside crest.
  if (largeText) {
    return <View style={style.list}>{items}</View>;
  }

  return (
    // Swipe lock (Tab bar revision 2026-12-03, rule 5): the row keeps the finger until its edge.
    <SwipeLockedScrollView
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={style.row}
    >
      {items}
    </SwipeLockedScrollView>
  );
}
