import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Button, Text } from "@/ui";
import { searchSectionStyle } from "./search-section-style";

/** The scrolling body of Søg and the pages below it. */
export function SearchScroll({
  children,
  bottomInset = 0,
  testID,
  dismissKeyboardOnDrag = false,
}: {
  children: ReactNode;
  /** For a screen whose keyboard has no way to close itself, such as a number pad. */
  dismissKeyboardOnDrag?: boolean;
  /** Room for the native tab bar on the root place, or the home indicator below it. */
  bottomInset?: number;
  testID?: string;
}) {
  const style = searchSectionStyle(useKitTheme());

  return (
    <ScrollView
      testID={testID}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={dismissKeyboardOnDrag ? "on-drag" : "none"}
      contentContainerStyle={[
        style.body,
        { paddingBottom: style.body.paddingBottom + bottomInset },
      ]}
    >
      {children}
    </ScrollView>
  );
}

export function SearchSection({
  title,
  count,
  countTestID,
  action,
  testID,
  children,
}: {
  title: string;
  count?: number;
  countTestID?: string;
  action?: { label: string; onPress: () => void; testID?: string };
  testID?: string;
  children: ReactNode;
}) {
  const style = searchSectionStyle(useKitTheme());

  return (
    <View testID={testID} style={style.section}>
      <View style={style.heading}>
        <View style={style.title}>
          <Text variant="heading" accessibilityRole="header">
            {title}
          </Text>
          {count === undefined ? null : (
            <Text variant="caption" color="contentSecondary" testID={countTestID}>
              {count}
            </Text>
          )}
        </View>
        {action ? <Button size="compact" trailingIcon="chevron-forward" {...action} /> : null}
      </View>
      {children}
    </View>
  );
}

/** Rows that keep the screen's inset, with their hairlines. */
export function SearchRows({ children, testID }: { children: ReactNode; testID?: string }) {
  const style = searchSectionStyle(useKitTheme());

  return (
    <View testID={testID} style={style.rows}>
      {children}
    </View>
  );
}
