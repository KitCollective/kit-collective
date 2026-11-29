import { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { type AvatarSize, avatarInitial, avatarStyle } from "./avatar-style";
import { Text } from "./text";

export type AvatarProps = {
  /** The Collector's name; its first letter stands in for a missing photo. */
  name: string;
  /** Spoken name of the picture, from the locale. */
  label: string;
  uri?: string | null;
  headers?: Record<string, string>;
  size?: AvatarSize;
};

export function Avatar({ name, label, uri, headers, size = "md" }: AvatarProps) {
  const theme = useKitTheme();
  const style = avatarStyle(theme, { size });
  const [failed, setFailed] = useState<string | null>(null);

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={style.box}>
      {uri && failed !== uri ? (
        <Image source={{ uri, headers }} style={styles.photo} onError={() => setFailed(uri)} />
      ) : (
        <Text variant={style.initialVariant} allowFontScaling={false}>
          {avatarInitial(name)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ photo: { width: "100%", height: "100%" } });
