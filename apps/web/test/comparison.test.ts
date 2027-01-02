import { describe, expect, it } from "vitest";
import { ref } from "vue";
import { sample } from "./sample";
import { comparisonCsv } from "../src/comparisonCsv";
import { useCatalogFilters } from "../src/composables/useCatalogFilters";

describe("model comparison", () => {
  it("combines precision, inclusive memory, cost and search with reset", () => {
    const filters = useCatalogFilters(
      ref([
        sample,
        { ...sample, slug: "unknown", hardwareRequirements: [] },
        { ...sample, openWeights: false },
      ]),
    );
    filters.query.value = " MIT ";
    filters.memory.value = "4";
    filters.budget.value = "0.1";
    expect(filters.models.value.map((model) => model.slug)).toEqual([
      "example",
      "unknown",
    ]);
    filters.precision.value = "bf16";
    expect(filters.models.value.map((model) => model.slug)).toEqual([
      "unknown",
    ]);
    filters.hideUnknownMemory.value = true;
    expect(filters.models.value).toEqual([]);
    filters.hideUnknownMemory.value = false;
    filters.memory.value = "12";
    expect(filters.models.value.map((model) => model.slug)).toEqual([
      "example",
      "unknown",
    ]);
    filters.budget.value = "0.09";
    expect(filters.models.value).toEqual([]);
    filters.resetFilters();
    expect(filters.models.value).toHaveLength(2);
  });

  it("keeps the catalog populated when memory or cost data is missing", () => {
    const filters = useCatalogFilters(
      ref([
        sample,
        {
          ...sample,
          slug: "missing",
          hardwareRequirements: [],
          costPerTaskUsd: null,
          intelligenceIndex: null,
        },
      ]),
    );
    filters.memory.value = "20";
    filters.budget.value = "0.1";
    expect(filters.models.value.map((model) => model.slug)).toEqual([
      "example",
      "missing",
    ]);
  });
  it("quotes formula-like text and exports numeric estimates and evidence flags", () => {
    const csv = comparisonCsv([sample], "demo", "bf16", Date.UTC(2026, 2));
    expect(csv).toContain('"Sourced catalog","demo","\' =TEST(""x"",1)"');
    expect(csv).toContain(
      ',60,0.1,"yes","bf16",10,"GPU",20,"yes","2026-01-01T00:00:00.000Z","yes"\r\n',
    );
  });
});
