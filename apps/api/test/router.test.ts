import { vi, afterEach, describe, expect, it } from "vitest";
import { StaticCatalogReader } from "../src/domain/catalog";
import { EmptyEvidenceReader } from "../src/domain/evidence";
import { StaticEvidenceReader } from "../src/domain/staticEvidence";
import { NullJobQueue } from "../src/queue/boss";
import {
  appRouter,
  createCallerFactory,
  type TrpcContext,
} from "../src/trpc/router";
import { observationFixture } from "./fixtures";

function caller(changes: Partial<TrpcContext> = {}) {
  return createCallerFactory(appRouter)({
    catalog: new StaticCatalogReader(),
    evidence: new StaticEvidenceReader(),
    jobs: new NullJobQueue(),
    ingestionAuthorized: true,
    reviewAuthorized: false,
    ...changes,
  });
}

describe("catalog router", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  it("returns filtered models with benchmark metadata", async () => {
    const result = await caller().models({
      alignment: "unknown",
      modality: "all",
    });
    expect(result.models.length).toBeGreaterThan(0);
    expect(result.models.every((model) => model.openWeights)).toBe(true);
    expect(result.models.every((model) => model.alignment === "unknown")).toBe(
      true,
    );
    expect(result.benchmark.version).toBe("unscored");
  });

  it("rejects an unknown model detail slug", async () => {
    await expect(caller().modelDetail({ slug: "missing" })).rejects.toThrow(
      "Unknown model slug",
    );
  });

  it("returns an explicit empty evidence overview without Postgres", async () => {
    const result = await caller().evidence();
    expect(result.sources[0]?.key).toBe("model-card");
    expect(result.changes).toEqual([]);
  });

  it("validates ingestion input and returns a queue id", async () => {
    await expect(
      caller().enqueueIngestion({
        sourceUrl: "https://example.com/benchmark.json",
        benchmarkName: "terminal-workflow-demo",
        benchmarkVersion: "0.1",
      }),
    ).resolves.toEqual({ jobId: "demo-disabled", accepted: true });
  });

  it("validates connector ingestion input", async () => {
    await expect(
      caller().enqueueConnectorRun({ connectorKey: "openrouter-models" }),
    ).resolves.toEqual({ jobId: "demo-disabled", accepted: true });
    await expect(
      caller().enqueueConnectorRun({ connectorKey: "huggingface-models" }),
    ).resolves.toEqual({ jobId: "demo-disabled", accepted: true });
  });

  it("explains that demo values have no evidence", async () => {
    const detail = await caller().modelEvidence({
      slug: "qwen-qwen3-4b-instruct-2507",
    });
    expect(detail.fields.map((field) => field.state)).toEqual([
      "pending_review",
      "no_evidence",
      "pending_review",
    ]);
    expect(detail.marketplaceListings).toEqual([]);
    expect(detail.benchmarks).toEqual([]);
    expect(detail.observations.length).toBeGreaterThan(0);
  });

  it("returns linked evidence with its provenance", async () => {
    const evidence = new EmptyEvidenceReader();
    evidence.forModel = () =>
      Promise.resolve({ observations: [observationFixture()], benchmarks: [] });
    const detail = await caller({ evidence }).modelEvidence({
      slug: "qwen-qwen3-4b-instruct-2507",
    });
    expect(detail.observations[0]).toMatchObject({
      reviewState: "unreviewed",
      sourceUrl: "https://source.example/models",
      basis: "author-tag:license:mit",
    });
  });

  it("limits review to the review token and a checked source", async () => {
    vi.stubEnv("PUBLIC_EVIDENCE_URLS", "https://source.example/license");
    const review = {
      targetType: "observation" as const,
      targetId: "00000000-0000-4000-8000-000000000001",
      decision: "approved" as const,
      reviewer: "synthetic reviewer",
      evidenceUrl: "https://source.example/license",
    };
    // The ingestion token is valid here, but it does not permit review.
    await expect(caller().reviewEvidence(review)).rejects.toThrow(
      "review token",
    );
    const reviewer = caller({ reviewAuthorized: true });
    await expect(reviewer.reviewEvidence(review)).rejects.toThrow(
      "Unknown observation",
    );
    await expect(
      reviewer.reviewEvidence({ ...review, evidenceUrl: undefined }),
    ).rejects.toThrow("https URL");
    await expect(
      reviewer.reviewEvidence({
        ...review,
        evidenceUrl: "javascript:alert(1)",
      }),
    ).rejects.toThrow();
  });
});

describe("read-only portfolio", () => {
  const demo = caller({
    readOnly: true,
    reviewAuthorized: true,
    ingestionAuthorized: true,
  });
  it("serves the sourced catalog without synthetic connector rows", async () => {
    const snapshot = await demo.snapshot();
    expect(snapshot.isDemo).toBe(true);
    expect(snapshot.models.length).toBeGreaterThanOrEqual(50);
    expect(snapshot.providers).toHaveLength(0);
    expect((await demo.evidence()).observations.length).toBeGreaterThan(0);
  });
  it("blocks every mutation even with both authorization flags", async () => {
    for (const request of [
      () =>
        demo.reviewEvidence({
          targetType: "observation",
          targetId: "00000000-0000-4000-8000-000000000001",
          decision: "rejected",
          reviewer: "fixture",
        }),
      () =>
        demo.enqueueIngestion({
          sourceUrl: "https://example.com/demo",
          benchmarkName: "demo",
          benchmarkVersion: "1",
        }),
      () => demo.enqueueConnectorRun({ connectorKey: "openrouter-models" }),
    ])
      await expect(request()).rejects.toMatchObject({
        code: "FORBIDDEN",
        message: "Portfolio mode is read-only",
      });
  });
  it("fails readiness without leaking the database error", async () => {
    const api = caller({
      ready: () => Promise.reject(new Error("private database detail")),
    });
    await expect(api.health()).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      message: "Catalog unavailable, empty or migrations pending",
    });
  });
});
