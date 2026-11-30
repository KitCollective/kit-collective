import { ScrollView, View } from "react-native";
import { resolvePhotoUrl } from "@/api/collection";
import { useKitTheme } from "@/kit-theme";
import { Crest, Pressable, Text } from "@/ui";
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
  const style = teamRowStyle(useKitTheme());

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={style.row}
    >
      {teams.map((team) => (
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
            <Text variant="caption" numberOfLines={1}>
              {team.label}
            </Text>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}
