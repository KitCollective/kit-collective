import { IdentityAuthError, isAccountSuspendedError } from "@/auth/identity-auth-error";
import { copy } from "@/locales";

/** Digits in the e-mail sign-in code. Mirrors `IDENTITY_CODE_LENGTH` in the API contract. */
export const CODE_LENGTH = 6;

/** Boxes on the code screen: one per digit. */
export const CODE_CELL_COUNT = CODE_LENGTH;

/** Seconds Send igen stays disabled after a code was sent. Not set by the design lock: flagged on KIT-275. */
export const RESEND_COUNTDOWN_SECONDS = 30;

/** Digits only, at most six: handles paste, autofill with spaces and a hardware keyboard. */
export function sanitizeCode(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, CODE_LENGTH);
}

export function isCompleteCode(code: string): boolean {
  return code.length === CODE_LENGTH;
}

export type CodeFailure = "wrong" | "expired" | "throttled" | "suspended" | "failed";

/**
 * What the collector sees after a code was refused: 401 is a wrong code, 410 an expired one (or
 * none), 429 too many attempts, and `ACCOUNT_SUSPENDED` a suspended account. Anything else, such
 * as no connection, is not the code's fault.
 */
export function codeFailureFromError(error: unknown): CodeFailure {
  if (!(error instanceof IdentityAuthError)) {
    return "failed";
  }
  if (isAccountSuspendedError(error)) {
    return "suspended";
  }
  if (error.status === 401) {
    return "wrong";
  }
  if (error.status === 410) {
    return "expired";
  }
  if (error.status === 429) {
    return "throttled";
  }
  return "failed";
}

/** "Send igen om 0:42" while the countdown runs, "Send igen" once it is done. */
export function resendLabel(seconds: number): string {
  if (seconds <= 0) {
    return copy.firstSession.code.resend;
  }
  const whole = Math.ceil(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return copy.firstSession.code.resendIn(`${minutes}:${rest}`);
}

/** One tick of the Send igen countdown. */
export function nextCountdown(seconds: number): number {
  return Math.max(0, seconds - 1);
}

export type CodeStepStatus = "idle" | "verifying" | "wrong" | "expired";

export type CodeStepState = {
  error: string | null;
  editable: boolean;
  resend: { label: string; disabled: boolean; primary: boolean };
};

/** What the code step shows for a status and the seconds left before a new code may be sent. */
export function codeStepState(status: CodeStepStatus, resendSeconds: number): CodeStepState {
  if (status === "expired") {
    return {
      error: copy.firstSession.code.expired,
      editable: false,
      resend: { label: copy.firstSession.code.resendExpired, disabled: false, primary: true },
    };
  }
  return {
    error: status === "wrong" ? copy.firstSession.code.wrong : null,
    editable: status !== "verifying",
    resend: {
      label: resendLabel(resendSeconds),
      disabled: resendSeconds > 0,
      primary: false,
    },
  };
}
