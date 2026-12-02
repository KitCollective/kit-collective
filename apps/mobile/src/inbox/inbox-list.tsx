import type { ReactNode } from "react";
import { ScrollView, SectionList, View } from "react-native";
import { INBOX_LOADING_SECTIONS, inboxListStyle } from "@/inbox/inbox-list-style";
import type { InboxListSection, InboxRow } from "@/inbox/inbox-view-model";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Skeleton, Text } from "@/ui";

type InboxListProps = {
  sections: InboxListSection[];
  /** Room for the tab bar under the last row. */
  bottomInset: number;
  renderRow: (row: InboxRow) => ReactNode;
};

export function InboxList({ sections, bottomInset, renderRow }: InboxListProps) {
  const style = inboxListStyle(useKitTheme());

  return (
    <SectionList
      sections={sections}
      keyExtractor={(row) => row.key}
      stickySectionHeadersEnabled={false}
      contentContainerStyle={{ paddingBottom: bottomInset }}
      renderSectionHeader={({ section }) => (
        <View
          testID={`inbox-section-${section.key}`}
          accessibilityRole="header"
          style={style.heading}
        >
          <View style={style.headingTitle}>
            <Text variant="heading">{section.title}</Text>
          </View>
          {section.count ? (
            <Text
              variant="caption"
              color="contentSecondary"
              testID={`inbox-section-${section.key}-count`}
            >
              {section.count}
            </Text>
          ) : null}
        </View>
      )}
      renderItem={({ item }) => <>{renderRow(item)}</>}
    />
  );
}

/** The list's shape while Indbakke is on its way. */
export function InboxLoading() {
  const { loading } = inboxListStyle(useKitTheme());

  return (
    <View accessible accessibilityLabel={copy.inbox.loading} testID="inbox-loading">
      {INBOX_LOADING_SECTIONS.map((section) => (
        <View key={section.key}>
          <View style={loading.heading}>
            <View style={loading.headingLine}>
              <Skeleton shape="line" />
            </View>
          </View>
          {section.rows.map((variant, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed placeholder rows
            <View key={index} style={loading.row}>
              <View style={variant === "bid" ? loading.thumb : loading.circle}>
                <Skeleton shape="tile" />
              </View>
              <View style={loading.lines}>
                <View style={loading.shortLine}>
                  <Skeleton shape="line" />
                </View>
                <View style={loading.longLine}>
                  <Skeleton shape="line" />
                </View>
              </View>
              {variant === "bid" ? (
                <View style={loading.amount}>
                  <Skeleton shape="line" />
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function InboxEmpty({ children }: { children: ReactNode }) {
  const style = inboxListStyle(useKitTheme());

  return <ScrollView contentContainerStyle={style.empty}>{children}</ScrollView>;
}

/** Words alone, where there is nothing to do but read them. */
export function InboxNotice({ title, body }: { title: string; body: string }) {
  const style = inboxListStyle(useKitTheme());

  return (
    <View style={style.notice}>
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="body" color="contentSecondary">
        {body}
      </Text>
    </View>
  );
}

/** The wide layout: the list beside the open thread. */
export function InboxColumns({ list, detail }: { list: ReactNode; detail: ReactNode }) {
  const style = inboxListStyle(useKitTheme());

  return (
    <View style={style.columns}>
      <View style={style.listColumn}>{list}</View>
      <View style={style.detailColumn}>{detail}</View>
    </View>
  );
}
