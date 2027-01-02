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
  expect(evidence.sources[0]?.key).toBe("model-card");
  expect(evidence.observations.length).toBeGreaterThan(0);
  expect(fetchSpy).not.toHaveBeenCalled();
});

it("loads model details and evidence from the baked snapshot", async () => {
  const fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
  const detail = await api.modelDetail.query({ slug: "qwen-qwen3-06b" });
  const records = await api.modelEvidence.query({ slug: "qwen-qwen3-06b" });
  expect(detail.model.slug).toBe("qwen-qwen3-06b");
  expect(detail.offers).toEqual([]);
  expect(records.modelSlug).toBe("qwen-qwen3-06b");
  expect(records.fields.length).toBeGreaterThan(0);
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
