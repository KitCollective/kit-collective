import * as SecureStore from "expo-secure-store";
import { fetchPrefs, updatePrefs } from "@/api/identity";
import { registerPushDevice, unregisterPushDevice } from "@/api/push";
import { createPushDevice } from "./push-device";
import { pushNative } from "./push-native";

const TOKEN_KEY = "kit.pushToken";

export const pushDevice = createPushDevice({
  native: pushNative,
  store: {
    load: () => SecureStore.getItemAsync(TOKEN_KEY),
    save: (token) => SecureStore.setItemAsync(TOKEN_KEY, token),
    clear: () => SecureStore.deleteItemAsync(TOKEN_KEY),
  },
  api: {
    register: registerPushDevice,
    unregister: unregisterPushDevice,
    pushEnabled: async (accessToken) => (await fetchPrefs(accessToken)).pushEnabled,
    turnPushOn: async (accessToken) => {
      await updatePrefs(accessToken, { pushEnabled: true });
    },
  },
});
