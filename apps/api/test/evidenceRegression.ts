import { sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { runConnector } from "../src/connectors/connectorRunner";
import { PostgresCatalogReader } from "../src/db/catalog";
import type { Database } from "../src/db/client";
import { insertEvidence } from "../src/db/evidence";
import { PostgresEvidenceReader } from "../src/db/evidenceReader";
import { models } from "../src/db/schema";
import { openCatalog } from "../src/domain/openCatalog";
import { NullJobQueue } from "../src/queue/boss";
import { appRouter, createCallerFactory } from "../src/trpc/router";

function required<T>(value: T | undefined | null): T {
  if (value == null) throw new Error("missing expected regression fixture");
  return value;
}
export function regressionChecks(db: Database) {
  const evidence = new PostgresEvidenceReader(db);
  const client = (reviewAuthorized: boolean) =>
    createCallerFactory(appRouter)({
      catalog: new PostgresCatalogReader(db),
      evidence,
      jobs: new NullJobQueue(),
      ingestionAuthorized: false,
      reviewAuthorized,
    });
  const pub = client(false);
  const admin = client(true);
  const sample = required(openCatalog().models[0]);
  const slug = "review-test";
  const repo = "test/checked";
  const detail = () => pub.modelEvidence({ slug });
  const hub = (tags: string[], id = repo) =>
    runConnector(db, "huggingface-models", () =>
      Promise.resolve(Response.json([{ id, tags }])),
    );
  const review = (targetId: string, decision: "approved" | "rejected") =>
    admin.reviewEvidence({
      targetType: "observation",
      targetId,
      decision,
      reviewer: "fixture",
      evidenceUrl: "https://source.example/license",
    });
  const fixture = {
    ...sample,
    measuredAt: new Date(sample.measuredAt),
    staleAfter: new Date(sample.staleAfter),
  };
  it("never associates a null repository via its display placeholder", async () => {
    await db
      .insert(models)
      .values({ ...fixture, slug: "missing-id", huggingFaceId: null });
    const id = "unreviewed/missing-id";
    await hub(["license:example"], id);
    const [claim] = (
      await pub.observations({ subjectKey: id, metric: "huggingface.license" })
    ).items;
    await review(required(claim).id, "approved");
    const data = await pub.modelEvidence({ slug: "missing-id" });
    expect(data.observations).toEqual([]);
    expect(data.fields.every((f) => !f.applied)).toBe(true);
  });
  it("resolves the historical citation and preserves drift after rejection", async () => {
    await db.insert(models).values({ ...fixture, slug, huggingFaceId: repo });
    await hub(["license:first"]);
    const id = required((await detail()).fields[0]?.observationId);
    await review(id, "approved");
    await hub(["license:second"]);
    const [current] = (
      await pub.observations({
        subjectKey: repo,
        metric: "huggingface.license",
      })
    ).items;
    await review(required(current).id, "rejected");
    const changed = await detail();
    expect(changed.fields[0]).toMatchObject({
      state: "changed_since_review",
      observationId: id,
    });
    expect(changed.observations.find((r) => r.id === id)).toMatchObject({
      reviewEvidenceUrl: "https://source.example/license",
      isCurrent: false,
      reviewState: "approved",
    });
    await hub([]);
    expect((await detail()).fields[0]?.state).toBe("changed_since_review");
    await hub(["license:first"]);
    const [again] = (
      await pub.observations({
        subjectKey: repo,
        metric: "huggingface.license",
      })
    ).items;
    expect(required(again).reviewState).toBe("unreviewed");
    await review(required(again).id, "approved");
    expect((await detail()).fields[0]?.state).toBe("approved");
  }, 10000);
  it("discards late writes, confirmations and withdrawals across overlapping runs", async () => {
    for (const tags of [["license:obsolete"], ["license:first"], []]) {
      let start!: () => void, finish!: () => void;
      const started = new Promise<void>((r) => {
        start = r;
      });
      const pending = new Promise<void>((r) => {
        finish = r;
      });
      const early = runConnector(db, "huggingface-models", async () => {
        start();
        await pending;
        return Response.json([{ id: repo, tags }]);
      });
      await started;
      await hub(["license:latest"]);
      const before = await pub.observations({
        subjectKey: repo,
        metric: "huggingface.license",
        currentOnly: false,
      });
      finish();
      expect((await early).superseded).toBe(true);
      const after = await pub.observations({
        subjectKey: repo,
        metric: "huggingface.license",
        currentOnly: false,
      });
      expect(after).toEqual(before);
      expect(after.items[0]?.value).toBe("latest");
      const src = (await pub.evidence()).sources.find(
        (s) => s.key === "huggingface-models",
      );
      expect(after.items[0]?.lastConfirmedAt).toBe(src?.lastFetchedAt);
    }
  }, 15000);
  it("removes rejected and closed associations but retains missing partial-feed rows", async () => {
    const listing = (id: string, open = true) => ({
      id,
      name: id,
      is_open_weight: open,
      hugging_face_id: repo,
      pricing: { prompt: "0.000001" },
    });
    const feed = (...data: ReturnType<typeof listing>[]) =>
      runConnector(db, "openrouter-models", () =>
        Promise.resolve(Response.json({ data })),
      );
    await feed(listing("one"), listing("two"));
    const identity = (await detail()).observations.find(
      (o) => o.metric === "openrouter.identity" && o.subjectKey === "one",
    );
    await review(required(identity).id, "rejected");
    expect(
      (await detail()).marketplaceListings.map((l) => l.listingId),
    ).toEqual(["two"]);
    await feed(listing("one", false));
    expect(
      (await detail()).marketplaceListings.map((l) => l.listingId),
    ).toEqual(["two"]);
    await feed(listing("two", false));
    expect((await detail()).marketplaceListings).toEqual([]);
    expect(
      (
        await pub.observations({ subjectKey: "two", currentOnly: false })
      ).items.every((o) => !!o.withdrawnAt),
    ).toBe(true);
  }, 10000);
  it("withholds legacy private URLs on all public evidence reads", async () => {
    const marker = "private-fixture";
    const unsafe = "https://source.example/run?ref=" + marker;
    const id = required(
      (
        await pub.observations({
          subjectKey: repo,
          metric: "huggingface.license",
        })
      ).items[0],
    ).id;
    await db.execute(
      sql`insert into evidence_reviews(observation_id,decision,reviewer,evidence_url) values (${id},'rejected','fixture',${unsafe})`,
    );
    await db.execute(sql`update source_documents set url=${unsafe}`);
    await db.execute(sql`update evidence_sources set url=${unsafe}`);
    await insertEvidence(db, {
      subjectSlug: slug,
      benchmarkName: "test",
      benchmarkVersion: "1",
      sourceUrl: unsafe,
      sourceHash: "b".repeat(64),
      sampleCount: 10,
      measuredAt: new Date(),
      payload: {},
    });
    for (const result of [
      await detail(),
      await pub.evidence(),
      await pub.observations({ currentOnly: false }),
      await pub.snapshot(),
    ]) {
      expect(JSON.stringify(result)).not.toContain(marker);
    }
    expect((await detail()).benchmarks[0]?.sourceUrl).toBeNull();
  });
}
