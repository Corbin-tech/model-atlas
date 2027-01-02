import { spawn } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresCatalogReader } from "../src/db/catalog";
import { createDatabase } from "../src/db/client";

const databaseUrl = process.env["ATLAS_TEST_DATABASE_URL"];
const cwd = fileURLToPath(new URL("..", import.meta.url));

function migrateUrl(url: string): string {
  const parsed = new URL(url);
  parsed.pathname = "/atlas_migrate_test";
  return parsed.toString();
}

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

function writeMigrationsThrough0005(target: string): void {
  cpSync("drizzle", target, { recursive: true });
  for (const name of readdirSync(target)) {
    if (name.startsWith("0006_")) rmSync(join(target, name));
  }
  const journalPath = join(target, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
    entries: { tag: string }[];
  };
  journal.entries = journal.entries.filter(
    (entry) => !entry.tag.startsWith("0006_"),
  );
  writeFileSync(journalPath, JSON.stringify(journal, null, 2) + "\n");
}

async function startApi(url: string, port: number) {
  const child = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], {
    cwd,
    env: {
      ...process.env,
      NODE_ENV: "development",
      ATLAS_MODE: "standard",
      DATABASE_URL: url,
      HOST: "127.0.0.1",
      PORT: String(port),
      WEB_ORIGIN: "http://127.0.0.1:5173",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (chunk: Buffer) => (output += chunk.toString()));
  child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString()));
  const started = Date.now();
  while (Date.now() - started < 15_000) {
    try {
      const health = await fetch(`http://127.0.0.1:${port}/trpc/health`);
      if (health.ok) return { child, output };
    } catch {
      // The process is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  child.kill("SIGTERM");
  throw new Error(`API did not become ready: ${output}`);
}

async function stopApi(child: ReturnType<typeof spawn>): Promise<void> {
  if (child.exitCode !== null) return;
  child.kill("SIGTERM");
  await new Promise((resolve) => child.on("close", resolve));
}

describe.skipIf(!databaseUrl)("parameter count source migration", () => {
  const url = migrateUrl(databaseUrl ?? "");
  const admin = new pg.Pool({
    connectionString: (databaseUrl ?? "").replace(/\/[^/]+$/, "/postgres"),
  });

  beforeAll(async () => {
    await admin.query("drop database if exists atlas_migrate_test");
    await admin.query("create database atlas_migrate_test");
  });

  afterAll(async () => {
    await admin.end();
  });

  it("keeps pre-existing rows and starts before and after the additive column", async () => {
    const folder = mkdtempSync(join(tmpdir(), "atlas-migrate-"));
    writeMigrationsThrough0005(folder);
    const { db, pool } = createDatabase(url);
    try {
      await migrate(db, { migrationsFolder: folder });
      await pool.query(
        `insert into models (
          slug, name, creator, country, modality, open_weights, hugging_face_id,
          license, alignment, parameter_count_billion, measured_at, stale_after
        ) values (
          'legacy-row', 'Legacy', 'Lab', 'unknown', 'text', true, 'lab/legacy',
          'mit', 'unknown', 7, now(), now() + interval '14 days'
        )`,
      );
      const before = await pool.query<{ exists: boolean }>(
        `select exists(
           select 1 from information_schema.columns
           where table_name = 'models' and column_name = 'parameter_count_source'
         ) as exists`,
      );
      expect(before.rows[0]?.exists).toBe(false);

      const reader = new PostgresCatalogReader(db);
      const absent = await reader.snapshot();
      expect(absent.models).toHaveLength(1);
      expect(absent.models[0]?.parameterCountBillion).toBe(7);
      expect(absent.models[0]?.parameterCountSource).toBe("model-card");

      const firstPort = await freePort();
      const first = await startApi(url, firstPort);
      const firstHealth = await fetch(
        `http://127.0.0.1:${firstPort}/trpc/health`,
      );
      expect(firstHealth.ok).toBe(true);
      const firstSnapshot = await fetch(
        `http://127.0.0.1:${firstPort}/trpc/snapshot`,
      );
      expect(firstSnapshot.ok).toBe(true);
      await stopApi(first.child);

      await migrate(db, { migrationsFolder: "drizzle" });
      const after = await pool.query<{
        slug: string;
        parameter_count_billion: number;
        parameter_count_source: string | null;
      }>(
        "select slug, parameter_count_billion, parameter_count_source from models",
      );
      expect(after.rows).toEqual([
        {
          slug: "legacy-row",
          parameter_count_billion: 7,
          parameter_count_source: null,
        },
      ]);

      const added = await reader.snapshot();
      expect(added.models[0]?.slug).toBe("legacy-row");
      expect(added.models[0]?.parameterCountSource).toBe("model-card");

      const secondPort = await freePort();
      const second = await startApi(url, secondPort);
      const secondHealth = await fetch(
        `http://127.0.0.1:${secondPort}/trpc/health`,
      );
      expect(secondHealth.ok).toBe(true);
      await stopApi(second.child);
    } finally {
      await pool.end();
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
