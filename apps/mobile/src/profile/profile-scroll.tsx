import type { ReactNode } from "react";
import { ScrollView } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { profileStyle } from "./profile-style";

/** The scrolling body of a Profil screen. */
export function ProfileScroll({
  children,
  bottomInset = 0,
}: {
  children: ReactNode;
  /** Room for the native tab bar on a tab place. */
  bottomInset?: number;
}) {
  const style = profileStyle(useKitTheme());

  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: style.scroll.paddingBottom + bottomInset }}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}
