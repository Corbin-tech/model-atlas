import "dotenv/config";
import { fileURLToPath } from "node:url";
import { DrizzleQueryError } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { checkedDatabaseUrl } from "../databaseUrl";
import { createDatabase } from "./client";
import { errorText } from "./errors";

// `drizzle-kit migrate` exits without the reason when a migration fails.
async function main(): Promise<void> {
  const databaseUrl = checkedDatabaseUrl(process.env);
  if (!databaseUrl) throw new Error("DATABASE_URL is required");
  const { db, pool } = createDatabase(databaseUrl);
  try {
    await migrate(db, {
      migrationsFolder: fileURLToPath(
        new URL("../../drizzle", import.meta.url),
      ),
    });
  } finally {
    await pool.end();
  }
  console.log("migrations are up to date");
}

main().catch((error: unknown) => {
  // One transaction runs all pending migrations.
  console.error(`no migration was applied: ${errorText(error)}`);
  if (
    error instanceof DrizzleQueryError &&
    error.cause instanceof pg.DatabaseError
  )
    console.error(`failed statement: ${error.query.trim()}`);
  process.exit(1);
});
