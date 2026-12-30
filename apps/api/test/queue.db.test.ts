import { DrizzleQueryError } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PgBossQueue } from "../src/queue/boss";

// Opt-in, with the same database as evidence.db.test.ts.
const databaseUrl = process.env["ATLAS_TEST_DATABASE_URL"];

describe.skipIf(!databaseUrl)("job queue in PostgreSQL", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  let queue: PgBossQueue;
  let started = false;

  async function job(id: string) {
    const { rows } = await pool.query<{
      state: string;
      output: unknown;
      heartbeat_seconds: number | null;
    }>(
      "select state, output, heartbeat_seconds from pgboss.job where id = $1",
      [id],
    );
    return rows[0];
  }

  beforeAll(async () => {
    const { rows } = await pool.query<{ name: string }>(
      "select current_database() as name",
    );
    if (!rows[0]?.name.endsWith("_test"))
      throw new Error("use a database whose name ends in _test");
    queue = await PgBossQueue.start(
      databaseUrl ?? "",
      () => {
        started = true;
        return new Promise(() => undefined);
      },
      () =>
        Promise.reject(
          new DrizzleQueryError(
            "insert into source_documents",
            ["synthetic payload"],
            new Error("disk full"),
          ),
        ),
    );
  }, 20_000);
  afterAll(async () => {
    vi.restoreAllMocks();
    await pool.end();
  });

  it("logs and stores the reason for a failure, not the payload", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const id = await queue.enqueueConnectorRun({
      connectorKey: "openrouter-models",
    });
    await vi.waitFor(
      async () => {
        expect(JSON.stringify((await job(id))?.output)).toContain("disk full");
      },
      { timeout: 8_000, interval: 200 },
    );
    expect(JSON.stringify((await job(id))?.output)).not.toContain("payload");
    expect(log).toHaveBeenCalledWith(
      `job ${id} in ingest-connector failed: disk full`,
    );
  }, 10_000);

  it("returns a busy job to the queue when the process stops", async () => {
    const id = await queue.enqueueIngest({
      sourceUrl: "https://source.example/run.json",
      benchmarkName: "synthetic",
      benchmarkVersion: "1",
    });
    await vi.waitFor(
      () => {
        expect(started).toBe(true);
      },
      { timeout: 8_000 },
    );
    // Without a heartbeat, a killed process keeps its job for 15 minutes.
    expect(await job(id)).toMatchObject({
      state: "active",
      heartbeat_seconds: 60,
    });
    await queue.stop();
    expect((await job(id))?.state).toBe("retry");
  }, 20_000);
});
