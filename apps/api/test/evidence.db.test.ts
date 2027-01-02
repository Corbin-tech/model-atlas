import { regressionChecks } from "./evidenceRegression";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, vi, describe, expect, it } from "vitest";
import { runConnector } from "../src/connectors/connectorRunner";
import { PostgresCatalogReader } from "../src/db/catalog";
import { createDatabase } from "../src/db/client";
import { insertEvidence } from "../src/db/evidence";
import { PostgresEvidenceReader } from "../src/db/evidenceReader";
import { models } from "../src/db/schema";
import { openCatalog } from "../src/domain/openCatalog";

// Opt-in: set this to an empty database whose name ends in "_test".
const databaseUrl = process.env["ATLAS_TEST_DATABASE_URL"];

describe.skipIf(!databaseUrl)("evidence storage in PostgreSQL", () => {
  const { db, pool } = createDatabase(databaseUrl ?? "");
  const evidence = new PostgresEvidenceReader(db);
  const catalog = new PostgresCatalogReader(db);
  const demo = openCatalog().models[0]!;
  const repo = demo.huggingFaceId;

  function hub(...rows: { id: string; tags: string[]; sha?: string }[]) {
    return runConnector(db, "huggingface-models", () =>
      Promise.resolve(Response.json(rows)),
    );
  }
  async function licenses(subjectKey = repo) {
    const page = await evidence.observations({
      subjectKey,
      metric: "huggingface.license",
      currentOnly: false,
      limit: 100,
      offset: 0,
    });
    return page.items;
  }
  async function source(key = "huggingface-models") {
    return (await evidence.overview()).sources.find((row) => row.key === key)!;
  }

  beforeAll(async () => {
    vi.stubEnv(
      "PUBLIC_EVIDENCE_URLS",
      "https://source.example/license,https://source.example/run",
    );
    const { rows } = await pool.query<{ name: string; tables: number }>(
      `select current_database() as name, count(*)::int as tables
       from information_schema.tables where table_schema = 'public'`,
    );
    if (!rows[0]?.name.endsWith("_test") || rows[0].tables > 0)
      throw new Error("use an empty database whose name ends in _test");
    await migrate(db, { migrationsFolder: "drizzle" });
    await db.insert(models).values({
      ...demo,
      measuredAt: new Date(demo.measuredAt),
      staleAfter: new Date(demo.staleAfter),
    });
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await pool.end();
  });

  it("advances the fetch time when the content does not change", async () => {
    await hub({ id: repo, tags: ["license:mit"] });
    const first = await source();
    await hub({ id: repo, tags: ["license:mit"] });
    const second = await source();
    expect(Date.parse(second.lastFetchedAt!)).toBeGreaterThan(
      Date.parse(first.lastFetchedAt!),
    );
    expect(second.lastObservationChangeAt).toBe(first.lastObservationChangeAt);
    expect(second).toMatchObject({ documentCount: 1, isStale: false });
    const [license] = await licenses();
    expect(license?.lastConfirmedAt).toBe(second.lastFetchedAt);
    expect(license?.observedAt).toBe(first.lastFetchedAt);
  });

  it("follows a source that returns to earlier content", async () => {
    const before = await source();
    await hub({ id: repo, tags: ["license:other"] });
    await hub({ id: repo, tags: ["license:mit"] });
    expect((await source()).latestContentHash).toBe(before.latestContentHash);
    const rows = await licenses();
    expect(rows.map((row) => row.value)).toEqual(["mit", "other", "mit"]);
    expect(rows.map((row) => row.isCurrent)).toEqual([true, false, false]);
    const { changes } = await evidence.overview();
    expect(changes.map((row) => row.nextValue)).toEqual(["mit", "other"]);
  });

  it("changes the catalog only after an approval, and flags drift", async () => {
    const state = async () => {
      const snapshot = await catalog.snapshot();
      return {
        license: snapshot.models[0]!.license,
        state: snapshot.evidence[0]!.fields[0]!.state,
      };
    };
    expect(await state()).toEqual({
      license: demo.license,
      state: "pending_review",
    });
    const [current] = await licenses();
    await evidence.review({
      targetType: "observation",
      targetId: current!.id,
      decision: "approved",
      reviewer: "synthetic reviewer",
      evidenceUrl: "https://source.example/license",
    });
    expect(await state()).toEqual({ license: "mit", state: "approved" });
    await hub({ id: repo, tags: ["license:other"] });
    expect(await state()).toEqual({
      license: "mit",
      state: "changed_since_review",
    });
    await evidence.review({
      targetType: "observation",
      targetId: current!.id,
      decision: "rejected",
      reviewer: "synthetic reviewer",
    });
    expect(await state()).toEqual({
      license: demo.license,
      state: "pending_review",
    });
  });

  it("withdraws a claim that the source no longer makes", async () => {
    await hub({ id: repo, tags: [] });
    const [latest] = await licenses();
    expect(latest).toMatchObject({ value: "other", isCurrent: false });
    expect(latest?.withdrawnAt).not.toBeNull();
  });

  it("keeps nothing from an interrupted import and completes on retry", async () => {
    const rows = [
      { id: "synthetic/a", tags: ["license:mit"] },
      { id: "synthetic/b", tags: ["license:mit"] },
    ];
    await db.execute(sql`create function fail_b() returns trigger language plpgsql as $$
      begin if new.subject_key = 'synthetic/b' then raise exception 'interrupted'; end if; return new; end $$`);
    await db.execute(
      sql`create trigger fail_b before insert on observations for each row execute function fail_b()`,
    );
    const before = await source();
    await expect(hub(...rows)).rejects.toThrow();
    expect(await licenses("synthetic/a")).toEqual([]);
    expect(await source()).toMatchObject({
      lastFetchedAt: before.lastFetchedAt,
      documentCount: before.documentCount,
      lastJobStatus: "failed",
    });
    await db.execute(sql`drop trigger fail_b on observations`);
    await hub(...rows);
    expect(await licenses("synthetic/a")).toHaveLength(1);
    expect(await licenses("synthetic/b")).toHaveLength(1);
  });

  it("serializes two runs of one connector", async () => {
    const row = { id: "synthetic/parallel", tags: ["license:mit"] };
    // Identical payloads would already wait for each other on the content hash.
    await Promise.all(["a", "b", "c"].map((sha) => hub({ ...row, sha })));
    expect(await licenses("synthetic/parallel")).toHaveLength(1);
  });

  it("shows a source whose first run failed", async () => {
    await expect(
      runConnector(db, "openrouter-models", () =>
        Promise.resolve(new Response(null, { status: 503 })),
      ),
    ).rejects.toThrow("503");
    expect(await source("openrouter-models")).toMatchObject({
      lastFetchedAt: null,
      isStale: true,
      lastJobStatus: "failed",
    });
  });

  it("does not treat an empty listing as fresh data", async () => {
    const before = await source();
    await expect(hub()).rejects.toThrow("no usable records");
    expect((await source()).lastFetchedAt).toBe(before.lastFetchedAt);
  });

  it("links listings by the repository ID that the source declares", async () => {
    const listing = (id: string, huggingFaceId: string | null) => ({
      id,
      name: id,
      hugging_face_id: huggingFaceId,
      is_open_weight: true,
      pricing: { prompt: "0.000001", completion: "0.000002" },
    });
    await runConnector(db, "openrouter-models", () =>
      Promise.resolve(
        Response.json({
          data: [listing("synthetic/linked", repo), listing("other/x", null)],
        }),
      ),
    );
    const { observations } = await evidence.forModel(demo);
    const listed = observations.filter(
      (row) => row.sourceKey === "openrouter-models",
    );
    expect(new Set(listed.map((row) => row.subjectKey))).toEqual(
      new Set(["synthetic/linked"]),
    );
  });

  it("stores one benchmark document once and tracks its review", async () => {
    const record = {
      subjectSlug: demo.slug,
      benchmarkName: "synthetic",
      benchmarkVersion: "1",
      sourceUrl: "https://source.example/run.json",
      sourceHash: "a".repeat(64),
      sampleCount: 7,
      measuredAt: new Date("2026-12-01T00:00:00.000Z"),
      payload: { score: 1 },
    };
    expect(
      await Promise.all([
        insertEvidence(db, record),
        insertEvidence(db, record),
      ]),
    ).toEqual(expect.arrayContaining([true, false]));
    const before = await catalog.snapshot();
    const [stored] = (await evidence.forModel(demo)).benchmarks;
    expect(stored?.reviewState).toBe("unreviewed");
    await evidence.review({
      targetType: "benchmark",
      targetId: stored!.id,
      decision: "approved",
      reviewer: "synthetic reviewer",
      evidenceUrl: "https://source.example/run",
    });
    const { benchmarks } = await evidence.forModel(demo);
    expect(benchmarks).toHaveLength(1);
    expect(benchmarks[0]?.reviewState).toBe("approved");
    // No scoring rule exists, so approved runs must not change a score.
    expect((await catalog.snapshot()).models).toEqual(before.models);
  });
  regressionChecks(db);
});
