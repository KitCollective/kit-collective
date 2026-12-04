import { isAccountSuspendedResponse } from "@/auth/identity-auth-error";

let suspendedListener: (() => void) | null = null;

/** Hears when a signed-in call answers that the account is suspended. Returns the unsubscribe. */
export function onAccountSuspended(listener: () => void): () => void {
  suspendedListener = listener;
  return () => {
    if (suspendedListener === listener) {
      suspendedListener = null;
    }
  };
}

/**
 * Every API call goes through here. A 401 with `ACCOUNT_SUSPENDED` means Staff suspended the
 * account while it was signed in: the app is told, and the answer still goes back to the caller.
 */
export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(input, init);
  if (response.status === 401 && (await isAccountSuspendedResponse(response))) {
    suspendedListener?.();
  }
  return response;
}
