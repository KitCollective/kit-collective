import {
  IdentityAuthError,
  isAccountSuspendedError,
  isIdentityAuthThrottleError,
} from "@/auth/identity-auth-error";

export type AuthErrorFeedback = {
  fieldError: string | null;
  showThrottleBanner: boolean;
  showSuspendedBanner: boolean;
};

export function resolveAuthErrorFeedback(
  error: unknown,
  fallbackMessage: string,
): AuthErrorFeedback {
  const none = { fieldError: null, showThrottleBanner: false, showSuspendedBanner: false };
  if (isAccountSuspendedError(error)) {
    return { ...none, showSuspendedBanner: true };
  }
  if (isIdentityAuthThrottleError(error)) {
    return { ...none, showThrottleBanner: true };
  }
  if (error instanceof IdentityAuthError) {
    return { ...none, fieldError: error.message };
  }
  return { ...none, fieldError: fallbackMessage };
}
