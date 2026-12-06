import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Banner, Button, Skeleton, Text } from "@/ui";
import { jerseyGridStyle } from "./jersey-grid-style";
import { searchSectionStyle } from "./search-section-style";
import type { SearchFailure } from "./search-view-model";

/** The shape of a page of tiles while it is on its way. Not drawn: tiles as in the grid. */
export function SearchLoading() {
  const theme = useKitTheme();
  const style = searchSectionStyle(theme);
  const grid = jerseyGridStyle(theme);

  return (
    <View
      testID="search-loading"
      accessible
      accessibilityLabel={copy.search.loading}
      style={style.body}
    >
      <View style={style.loadingLine}>
        <Skeleton shape="line" />
      </View>
      <View style={grid.grid}>
        {["first", "second"].map((row) => (
          <View key={row} style={grid.row}>
            {["left", "right"].map((cell) => (
              <View key={cell} style={grid.cell}>
                <Skeleton shape="tile" />
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

/** Offline or a failed load, with one way to try again. */
export function SearchFailureBanner({
  failure,
  onRetry,
  title = copy.search.errorTitle,
}: {
  failure: SearchFailure;
  onRetry: () => void;
  title?: string;
}) {
  const offline = failure === "offline";

  return (
    <Banner
      testID={`search-${failure}`}
      variant={failure}
      title={offline ? copy.search.offlineTitle : title}
      message={offline ? copy.search.offlineBody : undefined}
      action={{ label: copy.search.retry, onPress: onRetry, testID: "search-retry" }}
    />
  );
}

/** Words alone, where there is nothing to show. */
export function SearchNotice({
  title,
  body,
  action,
  testID,
}: {
  title: string;
  /** Left out on a root empty state: one line is enough there. */
  body?: string;
  /** The one way on from an empty or not-found page: a pill under the line. */
  action?: { label: string; onPress: () => void; testID?: string };
  testID?: string;
}) {
  const style = searchSectionStyle(useKitTheme());

  return (
    <View testID={testID} style={style.notice}>
      <Text variant="screenTitle" accessibilityRole="header">
        {title}
      </Text>
      {body ? (
        <Text variant="body" color="contentSecondary">
          {body}
        </Text>
      ) : null}
      {action ? (
        <View style={style.noticeAction}>
          <Button size="compact" {...action} />
        </View>
      ) : null}
    </View>
  );
}
