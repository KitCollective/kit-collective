import * as SplashScreen from "expo-splash-screen";
import { useEffect, useMemo } from "react";
import { ActivityIndicator, useColorScheme, View } from "react-native";
import { buildTheme, resolveScheme } from "@/kit-theme/theme";
import { splashLoadingStyle } from "./splash-loading-style";

/**
 * Boot / auth hold. The canvas plate (the native splash colour, so there is no flash) with a spinner; the welcome wall owns the first impression.
 * It is shown before the theme provider is mounted (while the fonts load), so it builds its own
 * theme from the system scheme instead of reading the provider.
 */
export function LoadingScreen() {
  const system = useColorScheme();
  const theme = useMemo(
    () => buildTheme({ scheme: resolveScheme(null, system), reduceMotion: false }),
    [system],
  );
  const style = splashLoadingStyle(theme);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  return (
    <View style={style.screen}>
      <ActivityIndicator color={style.spinner} />
    </View>
  );
}
