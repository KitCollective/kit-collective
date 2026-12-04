import type { Db } from "@kit/db";
import { moderationBlock, user } from "@kit/db";
import { and, eq, isNotNull, ne, or } from "drizzle-orm";

/**
 * The Collectors `userId` does not see and is not seen by: those either of them blocked, and every
 * Suspended Collector (ADR-0074: for other Collectors a suspended one works as a blocked one does).
 */
export async function loadBlockedPeerIds(db: Db, userId: string): Promise<Set<string>> {
  const [blocks, suspended] = await Promise.all([
    db
      .select({ blockerId: moderationBlock.blockerId, blockedId: moderationBlock.blockedId })
      .from(moderationBlock)
      .where(or(eq(moderationBlock.blockerId, userId), eq(moderationBlock.blockedId, userId))),
    db
      .select({ id: user.id })
      .from(user)
      .where(and(isNotNull(user.suspendedAt), ne(user.id, userId))),
  ]);

  const blocked = new Set(
    blocks.map((row) => (row.blockerId === userId ? row.blockedId : row.blockerId)),
  );
  for (const row of suspended) {
    blocked.add(row.id);
  }
  return blocked;
}

/** Whether `userId` and `peerId` are blocked from each other, by a block or a suspension. */
export async function isBlockedPair(db: Db, userId: string, peerId: string): Promise<boolean> {
  const [blocks, suspended] = await Promise.all([
    db
      .select({ id: moderationBlock.id })
      .from(moderationBlock)
      .where(
        or(
          and(eq(moderationBlock.blockerId, userId), eq(moderationBlock.blockedId, peerId)),
          and(eq(moderationBlock.blockerId, peerId), eq(moderationBlock.blockedId, userId)),
        ),
      )
      .limit(1),
    db
      .select({ id: user.id })
      .from(user)
      .where(and(eq(user.id, peerId), isNotNull(user.suspendedAt)))
      .limit(1),
  ]);
  return blocks.length > 0 || suspended.length > 0;
}

/** Whether the User with this id, or this e-mail, is Suspended: no mail and no push reach them. */
export async function isSuspended(
  db: Db,
  who: { id: string } | { email: string },
): Promise<boolean> {
  const [row] = await db
    .select({ id: user.id })
    .from(user)
    .where(
      and(
        "id" in who ? eq(user.id, who.id) : eq(user.email, who.email),
        isNotNull(user.suspendedAt),
      ),
    )
    .limit(1);
  return Boolean(row);
}
