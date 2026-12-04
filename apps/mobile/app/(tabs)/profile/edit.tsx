import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import Toast from "react-native-toast-message";
import { resolveAvatarUrl, updateProfile, uploadAvatar } from "@/api/identity";
import { useAuth } from "@/auth/AuthProvider";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { AboutSheet } from "@/profile/about-sheet";
import { ProfileScroll } from "@/profile/profile-scroll";
import { profileStyle } from "@/profile/profile-style";
import { editProfileRows } from "@/profile/profile-view-model";
import { UsernameSheet } from "@/profile/username-sheet";
import { Avatar, Button, DrillHeader, ListRow, Screen } from "@/ui";

const showFailure = (message: string) =>
  Toast.show({ type: "kitError", position: "bottom", text1: message });

export default function EditProfileScreen() {
  const router = useRouter();
  const style = profileStyle(useKitTheme());
  const { accessToken, user, refreshUser } = useAuth();
  const [open, setOpen] = useState<"username" | "about" | null>(null);
  /** The switch's own answer while it is being saved. */
  const [pendingShowCity, setPendingShowCity] = useState<boolean | null>(null);

  const reload = useCallback(() => {
    void refreshUser().catch(() => undefined);
  }, [refreshUser]);
  useFocusEffect(reload);

  const close = () => setOpen(null);
  const saved = () => {
    close();
    reload();
  };

  async function changePhoto(token: string) {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.9,
      base64: true,
    });
    const base64 = result.canceled ? null : result.assets[0]?.base64;
    if (!base64) {
      return;
    }
    try {
      await uploadAvatar(token, base64);
      await refreshUser();
    } catch {
      showFailure(copy.profile.photoFailed);
    }
  }

  async function changeShowCity(token: string, showCity: boolean) {
    setPendingShowCity(showCity);
    try {
      await updateProfile(token, { showCity });
      await refreshUser();
    } catch {
      showFailure(copy.profile.changeFailed);
    } finally {
      setPendingShowCity(null);
    }
  }

  const rows = user ? editProfileRows(user) : null;

  return (
    <Screen testID="profile-edit">
      <DrillHeader
        title={copy.profile.editProfile}
        backLabel={copy.profile.back}
        onBack={() => router.back()}
      />
      {user && rows && accessToken ? (
        <ProfileScroll>
          <View style={style.avatarBlock}>
            <Avatar
              name={user.handle}
              label={copy.profile.avatar}
              uri={resolveAvatarUrl(user.avatarUrl)}
              headers={{ Authorization: `Bearer ${accessToken}` }}
              size="lg"
            />
            <Button
              size="compact"
              icon="camera-outline"
              label={copy.profile.changePhoto}
              onPress={() => void changePhoto(accessToken)}
              testID="profile-change-photo"
            />
          </View>
          <ListRow
            variant="value"
            title={copy.profile.username}
            value={rows.handle}
            onPress={() => setOpen("username")}
            testID="profile-username-row"
          />
          <ListRow
            variant="value"
            title={copy.profile.about}
            value={rows.about}
            onPress={() => setOpen("about")}
            testID="profile-about-row"
          />
          <ListRow
            variant="value"
            title={copy.profile.city}
            value={rows.city}
            onPress={() => router.push("/(tabs)/profile/min-lokation")}
            testID="profile-city-row"
          />
          <ListRow
            variant="switch"
            title={copy.profile.showCity}
            helper={copy.profile.showCityHelper}
            on={pendingShowCity ?? user.showCity}
            disabled={pendingShowCity !== null}
            onChange={(value) => void changeShowCity(accessToken, value)}
            testID="profile-show-city"
          />
          <UsernameSheet
            visible={open === "username"}
            accessToken={accessToken}
            current={user.handle}
            onSaved={saved}
            onDismiss={close}
          />
          <AboutSheet
            visible={open === "about"}
            accessToken={accessToken}
            current={user.aboutMe ?? ""}
            onSaved={saved}
            onDismiss={close}
          />
        </ProfileScroll>
      ) : null}
    </Screen>
  );
}
