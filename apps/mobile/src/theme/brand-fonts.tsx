import { createContext, type ReactNode, useContext } from "react";

/** False when the Trøjerummet faces did not load: text then takes the system face. */
const FontsEnabledContext = createContext(true);

export function BrandFontsProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  return <FontsEnabledContext.Provider value={enabled}>{children}</FontsEnabledContext.Provider>;
}

export function useKitFontsEnabled(): boolean {
  return useContext(FontsEnabledContext);
}
