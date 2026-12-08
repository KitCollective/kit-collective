import { marketingConsentEvent } from "@kit/db";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { DbToken } from "../db/db.module.js";

export type ConsentTransaction = Parameters<Parameters<DbToken["transaction"]>[0]>[0];

/**
 * Holds one address until the transaction ends. Whatever reads an address's ledger and then writes
 * from what it read takes this first, so two requests cannot both act on the same state.
 */
export async function lockAddress(tx: ConsentTransaction, email: string): Promise<void> {
  const key = `newsletter-consent:${email}`;
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
}

/**
 * Where an address stands on the newsletter: its latest `confirmed`, `withdrawn` or `suppressed`
 * event. Undefined: there has never been consent. `requested` and `confirmation_sent` change nothing.
 */
export async function newsletterState(tx: ConsentTransaction, email: string) {
  const [latest] = await tx
    .select({
      event: marketingConsentEvent.event,
      occurredAt: marketingConsentEvent.occurredAt,
      textVersion: marketingConsentEvent.textVersion,
    })
    .from(marketingConsentEvent)
    .where(
      and(
        eq(marketingConsentEvent.email, email),
        eq(marketingConsentEvent.purpose, "newsletter"),
        inArray(marketingConsentEvent.event, ["confirmed", "withdrawn", "suppressed"]),
      ),
    )
    .orderBy(desc(marketingConsentEvent.occurredAt))
    .limit(1);
  return latest;
}
