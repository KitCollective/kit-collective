import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import {
  dividerStyle,
  type InlineOptions,
  type InsetOptions,
  inlineStyle,
  insetStyle,
  type StackOptions,
  screenStyle,
  stackStyle,
} from "./layout-style";

type Children = { children: ReactNode; testID?: string };

export function Screen({ children, testID, safeTop = true }: Children & { safeTop?: boolean }) {
  const theme = useKitTheme();
  const insets = useStableSafeAreaInsets();

  return (
    <View testID={testID} style={screenStyle(theme, { topInset: safeTop ? insets.top : 0 })}>
      {children}
    </View>
  );
}

export function Stack({ children, testID, ...options }: Children & StackOptions) {
  const theme = useKitTheme();
  return (
    <View testID={testID} style={stackStyle(theme, options)}>
      {children}
    </View>
  );
}

export function Inline({ children, testID, ...options }: Children & InlineOptions) {
  const theme = useKitTheme();
  return (
    <View testID={testID} style={inlineStyle(theme, options)}>
      {children}
    </View>
  );
}

export function Inset({ children, testID, ...options }: Children & InsetOptions) {
  const theme = useKitTheme();
  return (
    <View testID={testID} style={insetStyle(theme, options)}>
      {children}
    </View>
  );
}

export function Divider() {
  const theme = useKitTheme();
  return <View style={[styles.hairline, dividerStyle(theme)]} />;
}

const styles = StyleSheet.create({
  hairline: { height: StyleSheet.hairlineWidth, alignSelf: "stretch" },
});
