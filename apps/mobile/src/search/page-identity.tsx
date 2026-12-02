import type { ReactNode } from "react";
import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Text } from "@/ui";
import { useLargeText } from "@/ui/use-large-text";
import { pageIdentityStyle } from "./page-identity-style";

export function PageIdentity({
  leading,
  title,
  caption,
  season,
  testID,
  captionTestID,
}: {
  /** A crest or an avatar. */
  leading?: ReactNode;
  title: string;
  caption: string | null;
  season?: string | null;
  testID?: string;
  captionTestID?: string;
}) {
  const { largeText } = useLargeText();
  const style = pageIdentityStyle(useKitTheme(), { largeText });

  return (
    <View testID={testID} style={style.row}>
      {leading}
      <View style={style.text}>
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
        {caption ? (
          <Text variant="caption" color="contentSecondary" testID={captionTestID}>
            {caption}
          </Text>
        ) : null}
      </View>
      {season ? <Text variant="season">{season}</Text> : null}
    </View>
  );
}

/** A block under the identity that keeps the screen's inset: words or a Button. */
export function PageBlock({ children }: { children: ReactNode }) {
  const style = pageIdentityStyle(useKitTheme());

  return <View style={style.block}>{children}</View>;
}

export function PageTabs({ children }: { children: ReactNode }) {
  const style = pageIdentityStyle(useKitTheme());

  return <View style={style.tabs}>{children}</View>;
}
