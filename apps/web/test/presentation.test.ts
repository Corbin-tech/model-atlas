import { expect, it, vi } from "vitest";
import { createSSRApp, ref } from "vue";
import { renderToString } from "vue/server-renderer";
import { intelligenceBenchmark } from "@model-atlas/shared";
import { sample } from "./sample";
import { useCatalogFilters } from "../src/composables/useCatalogFilters";
import { dashboardState } from "../src/composables/useDashboardUrl";
import { useModelDetail } from "../src/composables/useModelDetail";
import { orderedModels, parseOrder, defaultOrder } from "../src/catalogOrder";
import ModelTable from "../src/components/ModelTable.vue";
import ProviderOffers from "../src/components/ProviderOffers.vue";
import MethodologyPanel from "../src/components/MethodologyPanel.vue";

function state() {
  const filters = useCatalogFilters(ref([sample]));
  const tab = ref("models");
  return { ...dashboardState(filters, tab), filters, tab };
}
const base = "https://example.invalid/view?other=1#top";
it("round trips selection, sort and all filters without losing other URL fields", () => {
  const first = state();
  first.read(
    new URL(
      base.replace(
        "#",
        "&model=example&sort=-memory&precision=int4&alignment=aligned&modality=text&memory=4&budget=0.11&q=MIT#",
      ),
    ),
  );
  const url = first.write(new URL(base));
  const next = state();
  next.read(url);
  expect(next.filters.models.value).toEqual([sample]);
  expect(next.filters.budgetOptions.value.map((o) => o.value)).toContain(
    "0.11",
  );
  expect(next.detail.value).toBe("example");
  expect(next.order.value).toEqual({ key: "memory", descending: true });
  expect([...url.searchParams.keys()]).toHaveLength(9);
  expect(url.hash).toBe("#top");
  next.filters.resetFilters();
  next.tab.value = "providers";
  first.read(next.write(new URL(base)));
  expect(first.tab.value).toBe("providers");
  expect(first.detail.value).toBe("");
  expect(first.filters.query.value).toBe("");
  expect(first.filters.memory.value).toBe("any");
});
it("ignores malformed filters, tabs and unsupported sorts", () => {
  const s = state();
  s.read(
    new URL(
      base.replace(
        "#",
        "&tab=unknown&memory=-2&budget=Infinity&alignment=none&sort=niche&q=" +
          "a".repeat(200) +
          "#",
      ),
    ),
  );
  expect(s.tab.value).toBe("models");
  expect(s.filters.query.value.length).toBe(80);
  expect(s.filters.models.value).toEqual([]);
  s.filters.query.value = "";
  expect(s.filters.models.value).toEqual([sample]);
  expect(s.order.value).toEqual(defaultOrder);
  expect(s.write(new URL(base)).href).toBe(base);
});
it("sorts numerically with missing estimates last in either direction without mutating input", () => {
  const noMemory = {
    ...sample,
    slug: "unknown",
    hardwareRequirements: [],
    costPerTaskUsd: 10,
  };
  const input = [noMemory, sample];
  for (const key of ["memory", "-memory", "cost"]) {
    expect(orderedModels(input, parseOrder(key), "bf16")).toEqual([
      sample,
      noMemory,
    ]);
  }
  expect(input[0]).toBe(noMemory);
});
it("renders accessible sorting, stale and sample flags and detail affordance", async () => {
  const html = await renderToString(
    createSSRApp(ModelTable, {
      order: parseOrder("cost"),
      models: [{ ...sample, staleAfter: "2001-01-01T00:00:00Z" }],
      loading: false,
      precision: "any",
    }),
  );
  expect(html.match(/aria-sort=/g)).toHaveLength(1);
  for (const label of [
    'aria-sort="ascending"',
    'aria-haspopup="dialog"',
    'scope="col"',
    "stale",
    "low sample",
    "$0.1",
    "Sourced catalog",
    "estimate",
  ])
    expect(html).toContain(label);
  expect(html).not.toContain(">current<");
  expect(html).toContain("4.00B params");
  expect(html).toContain("4B exact");
});
it("keeps unknown parameter counts unlabeled by the display formatter", async () => {
  const html = await renderToString(
    createSSRApp(ModelTable, {
      order: parseOrder("name"),
      models: [
        {
          ...sample,
          slug: "unknown-params",
          parameterCountBillion: null,
          parameterCountSource: null,
          hardwareRequirements: [],
        },
      ],
      loading: false,
      precision: "any",
    }),
  );
  expect(html).toContain("parameters unreviewed");
});
it("shows all provider offers, small rates and exact context sizes", async () => {
  const offer = {
    provider: "A",
    modelSlug: "example",
    inputPricePerMillionUsd: 0.001,
    outputPricePerMillionUsd: 0.13,
    contextWindowTokens: 4096,
    throughputTokensPerSecond: 1,
    latencyMilliseconds: 20,
    regionCount: 3,
    measuredAt: sample.measuredAt,
  };
  const html = await renderToString(
    createSSRApp(ProviderOffers, {
      offers: [
        offer,
        { ...offer, provider: "B", outputPricePerMillionUsd: 0.09 },
      ],
    }),
  );
  expect(html.indexOf("$0.09")).toBeLessThan(html.indexOf("$0.13"));
  for (const label of [
    "$0.001",
    "$0.09",
    "$0.13",
    "4,096",
    "per million tokens",
    "2026-01-01",
  ])
    expect(html).toContain(label);
});
it("distinguishes unavailable evidence from an empty register and labels creator aggregation", async () => {
  const props = {
    benchmark: intelligenceBenchmark,
    releases: [],
    models: [],
    isDemo: false,
    failed: true,
    evidence: null,
  };
  const failed = await renderToString(createSSRApp(MethodologyPanel, props));
  expect(failed).toContain("Retry evidence");
  expect(failed).not.toContain("No sources returned");
  const empty = await renderToString(
    createSSRApp(MethodologyPanel, {
      ...props,
      failed: false,
      evidence: { sources: [], observations: [], changes: [] },
    }),
  );
  expect(empty).toContain("No sources returned");
  expect(empty).toContain("Latest release per creator");
  expect(empty).toContain(intelligenceBenchmark.version);
  expect(empty).toContain("derived from weights metadata");
});
it("queries by slug and retries after a missing detail", async () => {
  const query = vi
    .fn()
    .mockRejectedValueOnce({ data: { code: "NOT_FOUND" } })
    .mockResolvedValueOnce({
      model: sample,
      benchmark: intelligenceBenchmark,
      offers: [],
    });
  const state = useModelDetail(sample.slug, query);
  await state.load();
  expect(state.error.value).toContain("not found");
  await state.load();
  expect(query).toHaveBeenCalledWith(sample.slug);
  expect(state.model.value).toEqual(sample);
  expect(state.error.value).toBe("");
});
it("does not substitute a different model for a shared slug", async () => {
  const state = useModelDetail("other", () =>
    Promise.resolve({
      model: sample,
      benchmark: intelligenceBenchmark,
      offers: [],
    }),
  );
  await state.load();
  expect(state.model.value).toBeUndefined();
  expect(state.error.value).toBeTruthy();
});
