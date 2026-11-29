import type { IdentitySession } from "@kit/api-contract";
import { Platform, Settings } from "react-native";
import { verifySignInCode } from "@/api/identity";
import { e2eSignInFrom } from "@/auth/e2e-sign-in";
import { saveSession } from "@/auth/session";

// A code works once, and the bootstrap effect can run twice: both runs share one attempt.
let attempt: Promise<IdentitySession | null> | null = null;

async function signIn(): Promise<IdentitySession | null> {
  const login =
    Platform.OS === "ios"
      ? e2eSignInFrom({
          flag: process.env.EXPO_PUBLIC_E2E_SIGN_IN,
          apiUrl: process.env.EXPO_PUBLIC_API_URL,
          read: (key) => Settings.get(key),
        })
      : null;
  if (!login) {
    return null;
  }
  try {
    const session = await verifySignInCode(login.email, login.code);
    await saveSession(session);
    return session;
  } catch (error) {
    console.error("[e2e] sign-in from launch arguments failed", error);
    return null;
  }
}

/** The session a Device flow asked for through launch arguments; null everywhere else. */
export function sessionFromLaunchArguments(): Promise<IdentitySession | null> {
  attempt ??= signIn();
  return attempt;
}
