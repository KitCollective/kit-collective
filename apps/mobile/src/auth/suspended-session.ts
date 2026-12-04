import { copy } from "@/locales";

export type SuspendedNotice = { title: string; message: string };

/** What the app tells a Collector whose account Staff suspended. It never says why (ADR-0074). */
export function suspendedNotice(supportEmail: string | null): SuspendedNotice {
  return {
    title: copy.auth.suspended.title,
    message: copy.auth.suspended.message(supportEmail),
  };
}

/**
 * Ends a live session the API answered as suspended: signs out and shows the notice. Several calls
 * can fail at once; the Collector is signed out and told once, until a new session resets it.
 */
export function suspendedSessionEnd({
  signOut,
  show,
  supportEmail = null,
}: {
  signOut: () => Promise<void>;
  show: (notice: SuspendedNotice) => void;
  supportEmail?: string | null;
}) {
  let ending: Promise<void> | null = null;
  return {
    run(): Promise<void> {
      ending ??= signOut().then(() => show(suspendedNotice(supportEmail)));
      return ending;
    },
    reset(): void {
      ending = null;
    },
  };
}
