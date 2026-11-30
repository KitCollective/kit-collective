import { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { type CrestSize, crestInitial, crestStyle } from "./crest-style";
import { Text } from "./text";

export type CrestProps = {
  /** Mark served by the API. Missing or failing marks show the first letter. */
  uri?: string | null;
  /** Sent with the mark request; the API serves marks only to a signed-in Collector. */
  headers?: Record<string, string>;
  name: string;
  size?: CrestSize;
  /** Put a light plate behind the mark in dark mode. */
  plate?: boolean;
};

export function Crest({ uri, headers, name, size = "sm", plate = false }: CrestProps) {
  const theme = useKitTheme();
  const [failed, setFailed] = useState<string | null>(null);
  const hasMark = Boolean(uri) && failed !== uri;
  const style = crestStyle(theme, { size, plate, hasMark });

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={name} style={style.box}>
      {hasMark && uri ? (
        <Image
          source={{ uri, headers }}
          resizeMode="contain"
          style={styles.mark}
          onError={() => setFailed(uri)}
        />
      ) : (
        <Text variant={style.textVariant} allowFontScaling={style.letterScales}>
          {crestInitial(name)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ mark: { width: "100%", height: "100%" } });
