import "dotenv/config";
import { defineConfig } from "drizzle-kit";
import { checkedDatabaseUrl } from "./src/databaseUrl";

const databaseUrl = checkedDatabaseUrl(process.env);

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  // Without a URL, db:generate still works.
  ...(databaseUrl ? { dbCredentials: { url: databaseUrl } } : {}),
  strict: true,
  verbose: true,
});
