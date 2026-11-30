import { type Db, user, userJerseyView } from "@kit/db";
import { desc, eq, sql } from "drizzle-orm";

/** How many seen jerseys are kept per Collector. Older ones are dropped. */
const RECENTLY_SEEN_CAP = 8;

/**
 * Remembers that the Collector opened a jersey, unless they have turned remembering off. The
 * share lock on the user row makes a switch-off in flight win: it cannot delete the list while
 * this transaction is still about to add to it.
 */
export async function rememberSeenJersey(
  db: Db,
  collectorId: string,
  userJerseyId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [collector] = await tx
      .select({ remembers: user.privacyRecentlySeen })
      .from(user)
      .where(eq(user.id, collectorId))
      .for("share");
    if (!collector?.remembers) {
      return;
    }

    // clock_timestamp, not now(): two views must never tie.
    await tx
      .insert(userJerseyView)
      .values({ collectorId, userJerseyId, viewedAt: sql`clock_timestamp()` })
      .onConflictDoUpdate({
        target: [userJerseyView.collectorId, userJerseyView.userJerseyId],
        set: { viewedAt: sql`clock_timestamp()` },
      });

    await tx.execute(sql`
      delete from ${userJerseyView}
      where ${userJerseyView.collectorId} = ${collectorId}
        and ${userJerseyView.userJerseyId} not in (
          select ${userJerseyView.userJerseyId} from ${userJerseyView}
          where ${userJerseyView.collectorId} = ${collectorId}
          order by ${userJerseyView.viewedAt} desc
          limit ${RECENTLY_SEEN_CAP}
        )
    `);
  });
}

/** The ids the Collector has seen, latest first. Who may still see each one is the caller's call. */
export async function recentlySeenJerseyIds(db: Db, collectorId: string): Promise<string[]> {
  const rows = await db
    .select({ id: userJerseyView.userJerseyId })
    .from(userJerseyView)
    .where(eq(userJerseyView.collectorId, collectorId))
    .orderBy(desc(userJerseyView.viewedAt));
  return rows.map((row) => row.id);
}

export async function forgetSeenJerseys(
  db: Pick<Db, "delete">,
  collectorId: string,
): Promise<void> {
  await db.delete(userJerseyView).where(eq(userJerseyView.collectorId, collectorId));
}
