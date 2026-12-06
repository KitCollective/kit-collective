import { userJersey } from "@kit/db";
import { type SQL, sql } from "drizzle-orm";

/**
 * The UserJerseys another Collector may see: not Private, and not Hidden by Staff (ADR-0074).
 * Every read for someone other than the owner filters with this, so the two rules stay one.
 */
export function visibleToOthers(): SQL {
  return sql`(${userJersey.private} = false and ${userJersey.hiddenAt} is null)`;
}

/** The same rule for a row already read: `private` and `hiddenAt` as selected. */
export function isVisibleToOthers(row: { private: boolean; hiddenAt: Date | null }): boolean {
  return !row.private && row.hiddenAt === null;
}
