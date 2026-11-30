/**
 * The identity reads running right now, across screens. The overview and Confirm both run the
 * queue; a read one of them has claimed is waited for by the other, never asked twice.
 */
const claimed = new Set<string>();
const listeners = new Set<(key: string) => void>();

/** Null when another screen is already reading these photos. Call the result when done. */
export function claimIdentityRead(key: string): (() => void) | null {
  if (claimed.has(key)) {
    return null;
  }
  claimed.add(key);
  return () => {
    claimed.delete(key);
    for (const listener of listeners) {
      listener(key);
    }
  };
}

export function isIdentityReadClaimed(key: string): boolean {
  return claimed.has(key);
}

/** Runs after every finished read, with its key. Returns the way to stop listening. */
export function subscribeIdentityReads(listener: (key: string) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
