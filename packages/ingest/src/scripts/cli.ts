import { withTlsDefault } from "@kit/ingest-core";
import { Pool } from "pg";

/** Shared helpers for scripts: arguments and database connection (the URL is never logged). */
export function argValues(argv: string[], name: string): string[] {
  const values: string[] = [];
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === name) {
      for (let j = i + 1; j < argv.length; j += 1) {
        const value = argv[j];
        if (value === undefined || value.startsWith("--")) {
          break;
        }
        values.push(value);
      }
    }
  }
  return values;
}

export function hasFlag(argv: string[], name: string): boolean {
  return argv.includes(name);
}

export function createScriptPool(): Pool {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is required");
  }
  return new Pool({ connectionString: withTlsDefault(url), max: 2, statement_timeout: 0 });
}

export function printJson(label: string, data: unknown): void {
  process.stdout.write(`${label}\n${JSON.stringify(data, null, 2)}\n`);
}
