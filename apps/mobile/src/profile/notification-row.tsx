import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, Switch, Text } from "@/ui";
import { notificationStyle } from "./notification-style";
import type { NotificationSwitch, NotificationTopicRow } from "./notifications-view-model";

/** Names the two lanes. Screen readers get the channel from each switch instead. */
export function NotificationColumns({ pushBlocked }: { pushBlocked: boolean }) {
  const style = notificationStyle(useKitTheme());
  return (
    <View style={style.columns} accessibilityElementsHidden importantForAccessibility="no">
      <View style={style.lane}>
        <Text variant="caption" color={pushBlocked ? "contentDisabled" : "contentSecondary"}>
          {copy.settings.notificationList.push}
        </Text>
      </View>
      <View style={style.lane}>
        <Text variant="caption" color="contentSecondary">
          {copy.settings.notificationList.mail}
        </Text>
      </View>
    </View>
  );
}

/** One topic with its Push and Mail switches. A topic without a channel leaves its lane empty. */
export function NotificationRow({
  row,
  onPush,
  onMail,
}: {
  row: NotificationTopicRow;
  onPush: (on: boolean) => void;
  onMail: (on: boolean) => void;
}) {
  const style = notificationStyle(useKitTheme());
  const lane = (control: NotificationSwitch | null, onChange: (on: boolean) => void) => (
    <View style={style.lane}>
      {control ? (
        <Switch
          value={control.on}
          disabled={control.disabled}
          label={control.label}
          testID={control.testID}
          onChange={onChange}
        />
      ) : null}
    </View>
  );

  return (
    <View style={style.row}>
      <View style={style.title}>
        <Text variant="body">{row.title}</Text>
      </View>
      {lane(row.push, onPush)}
      {lane(row.mail, onMail)}
    </View>
  );
}

/** The phone blocks push: say so, and lead to the one place it can be changed. */
export function PushBlockedNotice({ onOpenSettings }: { onOpenSettings: () => void }) {
  const style = notificationStyle(useKitTheme());
  const words = copy.settings.notificationList;
  return (
    <View style={style.blocked} testID="notification-push-blocked">
      <Text variant="title" accessibilityRole="header">
        {words.blockedTitle}
      </Text>
      <Text variant="body" color="contentSecondary">
        {words.blockedBody}
      </Text>
      <View style={style.blockedAction}>
        <Button
          label={words.openSettings}
          testID="notification-open-settings"
          onPress={onOpenSettings}
        />
      </View>
    </View>
  );
}
