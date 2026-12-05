export const HANDLE_STATUSES = ["yours", "available", "taken"] as const;
export type HandleStatus = (typeof HANDLE_STATUSES)[number];

/** Persisted Identity facts — login, logout, failure, reset, provider link, lockout. */
export const AUTH_EVENT_KINDS = [
  "login",
  "logout",
  "failure",
  "reset",
  "provider_link",
  "lockout",
  /** Staff ended every session of this User. */
  "staff_revoke",
] as const;
export type AuthEventKind = (typeof AUTH_EVENT_KINDS)[number];

/** How serious Sentinel rates an Auth security detection; a detection may carry none. */
export const AUTH_DETECTION_SEVERITIES = ["low", "medium", "high"] as const;
export type AuthDetectionSeverity = (typeof AUTH_DETECTION_SEVERITIES)[number];

/** An Auth security detection is open until Staff marks it reviewed (ticket 49). */
export const AUTH_DETECTION_STATES = ["open", "reviewed"] as const;
export type AuthDetectionState = (typeof AUTH_DETECTION_STATES)[number];

/** Public collector handle — unique, never the email. */
export const HANDLE_MIN_LENGTH = 3;
export const HANDLE_MAX_LENGTH = 30;

export const HANDLE_PATTERN = /^[a-z][a-z0-9_]*$/;
