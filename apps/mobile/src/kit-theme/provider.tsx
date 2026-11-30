import { createContext, type ReactNode, useContext, useMemo } from "react";
import { useColorScheme } from "react-native";
import { useAppearanceOptional } from "@/theme/appearance";
import { useReduceMotion } from "@/theme/use-reduce-motion";
import { buildTheme, resolveScheme, type Theme } from "./theme";

const KitThemeContext = createContext<Theme | null>(null);

/** Must sit inside `AppearanceProvider`, so the Collector's choice is applied. */
export function KitThemeProvider({ children }: { children: ReactNode }) {
  const appearance = useAppearanceOptional();
  const system = useColorScheme();
  const reduceMotion = useReduceMotion();
  const scheme = resolveScheme(appearance?.effectiveScheme, system);
  const theme = useMemo(() => buildTheme({ scheme, reduceMotion }), [scheme, reduceMotion]);

  return <KitThemeContext.Provider value={theme}>{children}</KitThemeContext.Provider>;
}

export function useKitTheme(): Theme {
  const theme = useContext(KitThemeContext);
  if (!theme) {
    throw new Error("useKitTheme must be used within KitThemeProvider");
  }
  return theme;
}
