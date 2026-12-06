import {
  type AuthEvents,
  acceptAllCookieConsent,
  authEventsSchema,
  type CookieConsent,
  type CookieConsentUpdate,
  cookieConsentSchema,
  essentialOnlyCookieConsent,
  type HandleAvailabilityResponse,
  handleAvailabilityResponseSchema,
  type IdentityAccountUpdate,
  type IdentityExport,
  type IdentityLinkedProvider,
  type IdentityMe,
  type IdentityPrefs,
  type IdentityPrefsUpdate,
  type IdentityProfileUpdate,
  type IdentitySession,
  identityCodeAcceptedSchema,
  identityExportSchema,
  identityLinkedProviderSchema,
  identityMeSchema,
  identityPrefsSchema,
  identitySessionSchema,
  type NotificationPrefs,
  type NotificationPrefsUpdate,
  notificationPrefsSchema,
} from "@kit/api-contract";
import { apiFetch } from "@/api/api-fetch";
import {
  identityAuthErrorFromResponse,
  identityAuthErrorWithCode,
} from "@/auth/identity-auth-error";
import { copy } from "@/locales";
import { getApiBaseUrl } from "./config";

async function requestJson(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }

  return apiFetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers,
  });
}

/** Asks for a six-digit code by e-mail. The answer is the same for a new and an existing e-mail. */
export async function requestSignInCode(email: string): Promise<void> {
  const response = await requestJson("/v1/identity/code", {
    method: "POST",
    body: JSON.stringify({ email }),
  });

  if (!response.ok) {
    throw identityAuthErrorFromResponse(response, {
      fallbackMessage: copy.api.identity.sendCode,
    });
  }

  identityCodeAcceptedSchema.parse(await response.json());
}

/** A correct code registers or signs in. 401 wrong code, 410 expired, 429 too many attempts. */
export async function verifySignInCode(email: string, code: string): Promise<IdentitySession> {
  const response = await requestJson("/v1/identity/code/verify", {
    method: "POST",
    body: JSON.stringify({ email, code }),
  });

  if (!response.ok) {
    throw await identityAuthErrorWithCode(response, {
      fallbackMessage: copy.api.identity.verifyCode,
    });
  }

  return identitySessionSchema.parse(await response.json());
}

export async function loginSocial(
  provider: IdentityLinkedProvider,
  idToken: string,
): Promise<IdentitySession> {
  const payload = {
    provider: identityLinkedProviderSchema.parse(provider),
    idToken,
  };
  const response = await requestJson("/v1/identity/social", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw await identityAuthErrorWithCode(response, {
      fallbackMessage: copy.api.identity.login,
    });
  }

  return identitySessionSchema.parse(await response.json());
}

export async function fetchCurrentUser(accessToken: string): Promise<IdentityMe> {
  const response = await requestJson("/v1/identity/me", {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw await identityAuthErrorWithCode(response, {
      fallbackMessage: copy.api.identity.sessionExpired,
    });
  }

  return identityMeSchema.parse(await response.json());
}

export async function fetchHandleAvailability(
  accessToken: string,
  handle: string,
): Promise<HandleAvailabilityResponse> {
  const response = await requestJson(
    `/v1/identity/handle-availability?handle=${encodeURIComponent(handle)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  if (!response.ok) {
    throw new Error(copy.api.identity.checkHandle);
  }

  return handleAvailabilityResponseSchema.parse(await response.json());
}

export async function updateProfile(
  accessToken: string,
  update: IdentityProfileUpdate,
): Promise<IdentityMe> {
  const response = await requestJson("/v1/identity/me", {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(update),
  });

  if (response.status === 409) {
    throw new Error(copy.api.identity.handleTaken);
  }

  if (!response.ok) {
    throw new Error(copy.api.identity.saveProfile);
  }

  return identityMeSchema.parse(await response.json());
}

export async function uploadAvatar(
  accessToken: string,
  contentBase64: string,
): Promise<IdentityMe> {
  const response = await requestJson("/v1/identity/avatar", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ contentBase64 }),
  });

  if (!response.ok) {
    throw new Error(copy.api.identity.uploadAvatar);
  }

  return identityMeSchema.parse(await response.json());
}

export function resolveAvatarUrl(avatarUrl: string | null): string | null {
  if (!avatarUrl) {
    return null;
  }

  if (avatarUrl.startsWith("http")) {
    return avatarUrl;
  }

  return `${getApiBaseUrl()}${avatarUrl}`;
}

export async function updateAccount(
  accessToken: string,
  update: IdentityAccountUpdate,
): Promise<IdentityMe> {
  const response = await requestJson("/v1/identity/account", {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(update),
  });

  if (!response.ok) {
    throw new Error(copy.api.identity.saveAccount);
  }

  return identityMeSchema.parse(await response.json());
}

export async function deleteAccount(accessToken: string): Promise<void> {
  const response = await requestJson("/v1/identity/me", {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw new Error(copy.api.identity.deleteAccount);
  }
}

export async function logoutSession(accessToken: string): Promise<void> {
  await requestJson("/v1/identity/logout", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
}

export async function fetchAuthEvents(accessToken: string): Promise<AuthEvents> {
  const response = await requestJson("/v1/identity/auth-events", {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw new Error(copy.api.identity.authEvents);
  }

  return authEventsSchema.parse(await response.json());
}

export async function revokeAllSessions(accessToken: string): Promise<void> {
  const response = await requestJson("/v1/identity/sessions/revoke-all", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw new Error(copy.api.identity.revokeAll);
  }
}

export async function fetchPrefs(accessToken: string): Promise<IdentityPrefs> {
  const response = await requestJson("/v1/identity/prefs", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(copy.api.identity.prefs);
  }

  return identityPrefsSchema.parse(await response.json());
}

export async function updatePrefs(
  accessToken: string,
  update: IdentityPrefsUpdate,
): Promise<IdentityPrefs> {
  const response = await requestJson("/v1/identity/prefs", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify(update),
  });

  if (!response.ok) {
    throw new Error(copy.api.identity.savePrefs);
  }

  return identityPrefsSchema.parse(await response.json());
}

export async function fetchCookieConsent(accessToken: string): Promise<CookieConsent> {
  const response = await requestJson("/v1/identity/cookie-consent", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(copy.api.identity.cookieConsent);
  }

  return cookieConsentSchema.parse(await response.json());
}

export async function updateCookieConsent(
  accessToken: string,
  update: CookieConsentUpdate,
): Promise<CookieConsent> {
  const response = await requestJson("/v1/identity/cookie-consent", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify(update),
  });

  if (!response.ok) {
    throw new Error(copy.api.identity.saveCookieConsent);
  }

  return cookieConsentSchema.parse(await response.json());
}

export async function fetchAccountExport(accessToken: string): Promise<IdentityExport> {
  const response = await requestJson("/v1/identity/export", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(copy.api.identity.accountExport);
  }

  return identityExportSchema.parse(await response.json());
}

export { acceptAllCookieConsent, essentialOnlyCookieConsent };

export async function fetchNotificationPrefs(accessToken: string): Promise<NotificationPrefs> {
  const response = await requestJson("/v1/identity/notification-prefs", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(copy.api.identity.prefs);
  }

  return notificationPrefsSchema.parse(await response.json());
}

export async function updateNotificationPrefs(
  accessToken: string,
  update: NotificationPrefsUpdate,
): Promise<NotificationPrefs> {
  const response = await requestJson("/v1/identity/notification-prefs", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify(update),
  });

  if (!response.ok) {
    throw new Error(copy.api.identity.savePrefs);
  }

  return notificationPrefsSchema.parse(await response.json());
}
