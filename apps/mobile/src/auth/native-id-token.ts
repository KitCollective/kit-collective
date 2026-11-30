import type { IdentityLinkedProvider } from "@kit/api-contract";
import { copy } from "@/locales";

function requiredPublicEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(copy.auth.social.notConfigured);
  }
  return value;
}

async function requestGoogleNativeIdToken(): Promise<string> {
  const { GoogleSignin } = await import("@react-native-google-signin/google-signin");
  GoogleSignin.configure({
    iosClientId: requiredPublicEnv("EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID"),
    webClientId: requiredPublicEnv("EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID"),
  });
  await GoogleSignin.hasPlayServices();
  const result = await GoogleSignin.signIn();
  if (result.type !== "success" || !result.data.idToken) {
    throw new Error(copy.auth.social.failed);
  }
  return result.data.idToken;
}

async function requestFacebookNativeIdToken(): Promise<string> {
  const { AuthenticationToken, LoginManager, Settings } = await import("react-native-fbsdk-next");
  Settings.setAppID(requiredPublicEnv("EXPO_PUBLIC_FACEBOOK_APP_ID"));
  Settings.setClientToken(requiredPublicEnv("EXPO_PUBLIC_FACEBOOK_CLIENT_TOKEN"));
  Settings.initializeSDK();
  LoginManager.setLoginBehavior("native_only");
  const login = await LoginManager.logInWithPermissions(["public_profile", "email"], "limited");
  if (login.isCancelled) {
    throw new Error(copy.auth.social.failed);
  }
  const limited = await AuthenticationToken.getAuthenticationTokenIOS();
  const token = limited?.authenticationToken;
  if (!token) {
    throw new Error(copy.auth.social.failed);
  }
  return token;
}

export async function requestNativeIdToken(provider: IdentityLinkedProvider): Promise<string> {
  if (provider === "google") {
    return requestGoogleNativeIdToken();
  }
  return requestFacebookNativeIdToken();
}
