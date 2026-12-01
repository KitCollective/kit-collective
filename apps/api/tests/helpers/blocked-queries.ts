type Queryable = {
  query(sql: string): Promise<{ rows: Array<Record<string, unknown>> }>;
};

/** Resolves when `count` queries on this database wait for a lock, so a race runs in a known order. */
export async function waitForBlockedQueries(db: Queryable, count: number): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const { rows } = await db.query(
      "SELECT count(*)::int AS blocked FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'",
    );
    if (Number(rows[0]?.blocked) >= count) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`expected ${count} queries to wait for a lock`);
}
