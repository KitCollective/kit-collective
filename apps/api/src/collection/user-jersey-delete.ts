import type { Db } from "@kit/db";
import {
  jerseyDraft,
  userJersey,
  userJerseyFavorite,
  userJerseyPatch,
  userJerseyPhoto,
  visionLog,
} from "@kit/db";
import { photoObjectKeysForDeletion } from "@kit/domain";
import { InternalServerErrorException } from "@nestjs/common";
import { and, eq } from "drizzle-orm";
import type { ObjectStoreAdapter } from "./object-store.js";
import { type DeclinedBud, declinePendingBudsOnUserJersey } from "./user-jersey-buds.js";

/**
 * Removes one UserJersey: its photo bytes, then its rows. Shared by owner delete and Take-down.
 * When either step fails the bytes already deleted are put back, so the jersey is as it was.
 * Returns the Buds it declined, so the caller can tell their bidders. `alongside` runs in the
 * transaction that deletes the rows, so what it writes is kept only when the jersey is gone.
 */
export async function deleteUserJersey(
  db: Db,
  objectStore: ObjectStoreAdapter,
  { userJerseyId, userId }: { userJerseyId: string; userId: string },
  alongside?: (tx: Pick<Db, "insert">) => Promise<void>,
): Promise<DeclinedBud[]> {
  const photoRows = await db
    .select({ objectKey: userJerseyPhoto.objectKey })
    .from(userJerseyPhoto)
    .where(eq(userJerseyPhoto.userJerseyId, userJerseyId));

  const keysToDelete = new Set<string>();
  for (const photo of photoRows) {
    if (!photo.objectKey.startsWith(`user/${userId}/${userJerseyId}/`)) {
      throw new InternalServerErrorException("Invalid photo object key");
    }
    for (const key of photoObjectKeysForDeletion(photo.objectKey)) {
      keysToDelete.add(key);
    }
  }

  const photoBytes = new Map<string, Uint8Array>();
  for (const key of keysToDelete) {
    const bytes = await objectStore.getObject(key);
    if (bytes) {
      photoBytes.set(key, bytes);
    }
  }

  const deletedKeys: string[] = [];
  async function putBackDeletedBytes() {
    for (const key of deletedKeys) {
      const bytes = photoBytes.get(key);
      if (bytes) {
        await objectStore.putObject(key, bytes);
      }
    }
  }

  try {
    for (const key of keysToDelete) {
      if (!(await objectStore.objectExists(key))) {
        continue;
      }
      await objectStore.deleteObject(key);
      deletedKeys.push(key);
    }
  } catch {
    await putBackDeletedBytes();
    throw new InternalServerErrorException("Failed to delete photo bytes");
  }

  try {
    return await db.transaction(async (tx) => {
      const declined = await deleteUserJerseyRows(tx, { userJerseyId, userId });
      await alongside?.(tx);
      return declined;
    });
  } catch (error) {
    await putBackDeletedBytes();
    throw error;
  }
}

/**
 * Deletes one UserJersey and every row that points at it: its patches, the Favorites other
 * collectors hold on it, its Vision logs, its drafts and its photo rows. Pending Buds on it
 * are declined first.
 */
async function deleteUserJerseyRows(
  db: Pick<Db, "update" | "delete">,
  { userJerseyId, userId }: { userJerseyId: string; userId: string },
): Promise<DeclinedBud[]> {
  const declined = await declinePendingBudsOnUserJersey(db, userJerseyId);

  await db.delete(userJerseyPatch).where(eq(userJerseyPatch.userJerseyId, userJerseyId));
  await db.delete(userJerseyFavorite).where(eq(userJerseyFavorite.userJerseyId, userJerseyId));
  await db.delete(visionLog).where(eq(visionLog.userJerseyId, userJerseyId));
  await db.delete(jerseyDraft).where(eq(jerseyDraft.userJerseyId, userJerseyId));
  await db.delete(userJerseyPhoto).where(eq(userJerseyPhoto.userJerseyId, userJerseyId));
  await db
    .delete(userJersey)
    .where(and(eq(userJersey.id, userJerseyId), eq(userJersey.userId, userId)));

  return declined;
}
