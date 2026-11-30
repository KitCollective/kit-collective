import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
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
import { Text } from "./text";

type Children = { children: ReactNode; testID?: string };

export function Screen({
  children,
  testID,
  safeTop = true,
  safeBottom = false,
  avoidKeyboard = false,
}: Children & { safeTop?: boolean; safeBottom?: boolean; avoidKeyboard?: boolean }) {
  const theme = useKitTheme();
  const insets = useStableSafeAreaInsets();
  const style = screenStyle(theme, {
    topInset: safeTop ? insets.top : 0,
    bottomInset: safeBottom ? insets.bottom : undefined,
  });

  return (
    <View testID={testID} style={style}>
      {avoidKeyboard ? (
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.fill}
        >
          {children}
        </KeyboardAvoidingView>
      ) : (
        children
      )}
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

export function Divider({ label }: { label?: string } = {}) {
  const theme = useKitTheme();
  if (!label) {
    return <View style={[styles.hairline, dividerStyle(theme)]} />;
  }
  return (
    <View style={inlineStyle(theme, { gap: "md" })}>
      <View style={[styles.rule, dividerStyle(theme)]} />
      <Text variant="caption" color="contentSecondary">
        {label}
      </Text>
      <View style={[styles.rule, dividerStyle(theme)]} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hairline: { height: StyleSheet.hairlineWidth, alignSelf: "stretch" },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
});
