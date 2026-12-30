import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { errorText } from "./errors";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;
/** The database or an open transaction. */
export type DatabaseSession =
  Database | Parameters<Parameters<Database["transaction"]>[0]>[0];

export function createDatabase(databaseUrl: string): {
  db: Database;
  pool: pg.Pool;
} {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  // Without a listener, a lost idle connection stops the process.
  pool.on("error", (error) => {
    console.error(`database connection lost: ${errorText(error)}`);
  });
  return { db: drizzle(pool, { schema }), pool };
}
