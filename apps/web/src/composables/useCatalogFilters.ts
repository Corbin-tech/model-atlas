import { computed, ref, type Ref } from "vue";
import type { ModelSummary } from "@model-atlas/shared";
import {
  filterModels,
  shortlist,
  modelFilterSchema,
} from "@model-atlas/shared";

export function useCatalogFilters(catalog: Ref<ModelSummary[]>) {
  const query = ref("");
  const alignment = ref("all");
  const modality = ref("all");

  const precision = ref("any");
  const memory = ref("any");
  const budget = ref("any");
  const hideUnknownMemory = ref(false);
  const hideUnknownCost = ref(false);
  const precisionOptions = [
    { label: "Any precision", value: "any" },
    ...["int4", "int8", "bf16"].map((value) => ({
      label: value.toUpperCase(),
      value,
    })),
  ];
  const memoryOptions = [
    { label: "No limit", value: "any" },
    ...[4, 8, 12, 16, 20, 24, 32, 48, 64, 80, 96].map((gb) => ({
      label: String(gb) + " GB",
      value: String(gb),
    })),
  ];
  const budgetOptions = computed(() => [
    { label: "No limit", value: "any" },
    ...[
      ...new Set([
        ...catalog.value
          .filter((m) => m.openWeights)
          .map((model) => model.costPerTaskUsd)
          .filter((cost): cost is number => cost !== null),
        ...(budget.value === "any" ? [] : [Number(budget.value)]),
      ]),
    ]
      .sort((a, b) => a - b)
      .map((cost) => ({ label: "$" + String(cost), value: String(cost) })),
  ]);
  function resetFilters(): void {
    query.value = "";
    alignment.value = modality.value = "all";
    precision.value = memory.value = budget.value = "any";
    hideUnknownMemory.value = hideUnknownCost.value = false;
  }
  const models = computed(() =>
    shortlist(
      filterModels(
        catalog.value,
        modelFilterSchema.parse({
          query: query.value,
          alignment: alignment.value,
          modality: modality.value,
        }),
      ),
      precision.value,
      memory.value === "any" ? Infinity : Number(memory.value),
      budget.value === "any" ? Infinity : Number(budget.value),
      {
        hideUnknownMemory: hideUnknownMemory.value,
        hideUnknownCost: hideUnknownCost.value,
      },
    ),
  );

  const alignmentOptions = [
    { label: "All alignments", value: "all" },
    { label: "Aligned", value: "aligned" },
    { label: "Base", value: "base" },
    { label: "Abliterated", value: "abliterated" },
    { label: "Uncensored", value: "uncensored" },
    { label: "Unreviewed", value: "unknown" },
  ];
  const modalityOptions = [
    { label: "All modalities", value: "all" },
    { label: "Text", value: "text" },
    { label: "Multimodal", value: "multimodal" },
  ];
  return {
    query,
    alignment,
    modality,
    precision,
    memory,
    budget,
    hideUnknownMemory,
    hideUnknownCost,
    precisionOptions,
    memoryOptions,
    budgetOptions,
    alignmentOptions,
    modalityOptions,
    resetFilters,
    models,
  };
}
