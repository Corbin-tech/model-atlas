import { afterEach, expect, it, vi } from "vitest";
import { api } from "../src/api/staticCatalog";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("returns the sourced portfolio catalog without contacting the API", async () => {
  const fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
  const snapshot = await api.snapshot.query();
  const evidence = await api.evidence.query();
  expect(snapshot.isDemo).toBe(true);
  expect(snapshot.models.length).toBeGreaterThanOrEqual(50);
  expect(snapshot.models.some((model) => model.slug === "qwen-qwen3-06b")).toBe(
    true,
  );
  expect(snapshot.providers).toEqual([]);
  expect(snapshot.benchmark.version).toBe("unscored");
  expect(
    snapshot.models.every(
      (model) =>
        model.parameterCountBillion !== null &&
        (model.parameterCountSource === "model-card" ||
          model.parameterCountSource === "derived-from-weights-metadata"),
    ),
  ).toBe(true);
  expect(
    snapshot.models.some(
      (model) => model.parameterCountSource === "derived-from-weights-metadata",
    ),
  ).toBe(true);
  expect(evidence.sources.map((source) => source.key)).toEqual([
    "model-card",
    "weights-metadata",
  ]);
  expect(evidence.observations.length).toBeGreaterThan(0);
  expect(fetchSpy).not.toHaveBeenCalled();
});

it("loads model details and evidence from the baked snapshot", async () => {
  const fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
  const detail = await api.modelDetail.query({ slug: "qwen-qwen3-06b" });
  const derived = await api.modelDetail.query({
    slug: "qwen-qwen25-math-7b-instruct",
  });
  const records = await api.modelEvidence.query({ slug: "qwen-qwen3-06b" });
  const derivedRecords = await api.modelEvidence.query({
    slug: "qwen-qwen25-math-7b-instruct",
  });
  expect(detail.model.slug).toBe("qwen-qwen3-06b");
  expect(detail.model.parameterCountBillion).toBe(0.6);
  expect(detail.model.parameterCountSource).toBe("model-card");
  expect(derived.model.parameterCountBillion).toBe(7.615617);
  expect(derived.model.parameterCountSource).toBe(
    "derived-from-weights-metadata",
  );
  expect(detail.offers).toEqual([]);
  expect(records.modelSlug).toBe("qwen-qwen3-06b");
  expect(records.fields.length).toBeGreaterThan(0);
  expect(
    derivedRecords.observations.some(
      (row) => row.metric === "weights-metadata.parameters",
    ),
  ).toBe(true);
  expect(fetchSpy).not.toHaveBeenCalled();
});

it("reports a missing model without a network request", async () => {
  const fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
  await expect(
    api.modelDetail.query({ slug: "missing-model" }),
  ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
  await expect(
    api.modelEvidence.query({ slug: "missing-model" }),
  ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
  expect(fetchSpy).not.toHaveBeenCalled();
});
