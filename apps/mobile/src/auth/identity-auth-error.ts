import { copy } from "@/locales";

export class IdentityAuthError extends Error {
  readonly status: number;
  /** The API's error code, such as `ACCOUNT_SUSPENDED`, when the answer carried one. */
  readonly code: string | null;

  constructor(status: number, message: string, code: string | null = null) {
    super(message);
    this.name = "IdentityAuthError";
    this.status = status;
    this.code = code;
  }
}

export function isIdentityAuthThrottleError(error: unknown): boolean {
  return error instanceof IdentityAuthError && error.status === 429;
}

/** The API answered that the session is no longer valid. Nothing else signs a Collector out. */
export function isRejectedSessionError(error: unknown): boolean {
  return error instanceof IdentityAuthError && error.status === 401;
}

/** Staff suspended the account: a sign-in is refused, and a live session ends (ADR-0074). */
export function isAccountSuspendedError(error: unknown): boolean {
  return error instanceof IdentityAuthError && error.code === ACCOUNT_SUSPENDED;
}

const ACCOUNT_SUSPENDED = "ACCOUNT_SUSPENDED";

/** The `code` of an API error body, or null when the body has none or is not JSON. */
async function errorCodeOf(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.clone().json();
    return typeof body === "object" &&
      body !== null &&
      "code" in body &&
      typeof body.code === "string"
      ? body.code
      : null;
  } catch {
    return null;
  }
}

/** Whether the API refused this request because the account is Suspended. */
export async function isAccountSuspendedResponse(response: Response): Promise<boolean> {
  return (await errorCodeOf(response)) === ACCOUNT_SUSPENDED;
}

export function identityAuthErrorFromResponse(
  response: Response,
  options: {
    fallbackMessage: string;
  },
): IdentityAuthError {
  if (response.status === 429) {
    // Design-system gap (KIT-181): Danish Auth throttle Banner copy is not locked in
    // docs/design-system.md.
    return new IdentityAuthError(429, copy.auth.throttleBanner);
  }
  return new IdentityAuthError(response.status, options.fallbackMessage);
}

/** As `identityAuthErrorFromResponse`, and keeps the API's error code, read from the body. */
export async function identityAuthErrorWithCode(
  response: Response,
  options: { fallbackMessage: string },
): Promise<IdentityAuthError> {
  const error = identityAuthErrorFromResponse(response, options);
  const code = await errorCodeOf(response);
  return code === null ? error : new IdentityAuthError(error.status, error.message, code);
}
