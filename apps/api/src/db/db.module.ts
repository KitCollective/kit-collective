import { createDb, type Db } from "@kit/db";
import { Global, Module } from "@nestjs/common";

export const DB = Symbol("DB");
export type DbToken = Db;

/**
 * Unset keeps the pool's 2 s connect timeout (KIT-179). Only the local API of the Device flows
 * sets it, because a loaded CI runner can take longer than that to open a Postgres connection.
 */
function connectionTimeoutMillisFromEnv(): number | undefined {
  const raw = process.env.DATABASE_CONNECTION_TIMEOUT_MILLIS?.trim();
  if (!raw) {
    return undefined;
  }
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new Error(
      "DATABASE_CONNECTION_TIMEOUT_MILLIS must be a positive whole number of milliseconds",
    );
  }
  return Number(raw);
}

@Global()
@Module({
  providers: [
    {
      provide: DB,
      useFactory: (): Db => {
        const url = process.env.DATABASE_URL;
        if (!url) {
          throw new Error("DATABASE_URL is required");
        }
        return createDb(url, { connectionTimeoutMillis: connectionTimeoutMillisFromEnv() }).db;
      },
    },
  ],
  exports: [DB],
})
export class DbModule {}
