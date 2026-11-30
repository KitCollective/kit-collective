import { copy } from "@/locales";

/** How long ago a thread or a Bud happened, as short as the row has room for. */
export function formatThreadTime(iso: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 60) {
    return copy.inbox.age.minutes(Math.max(1, minutes));
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return copy.inbox.age.hours(hours);
  }
  return copy.inbox.age.days(Math.floor(hours / 24));
}
