import { computed, type Ref } from "vue";
import {
  isKnownNumber,
  isLowSample,
  minimumHardwareRequirement,
  type ModelSummary,
} from "@model-atlas/shared";

export function useCatalogSummary(
  models: Ref<ModelSummary[]>,
  precision: Ref<string>,
) {
  const staleCount = computed(
    () =>
      models.value.filter((model) => Date.parse(model.staleAfter) < Date.now())
        .length,
  );
  const lowSampleCount = computed(
    () => models.value.filter(isLowSample).length,
  );
  const bestCyber = computed(() => {
    const scores = models.value
      .map((model) => model.cyberIndex)
      .filter(isKnownNumber);
    return scores.length ? Math.max(...scores) : null;
  });
  const unrestrictedCount = computed(
    () =>
      models.value.filter(
        (model) =>
          model.alignment === "abliterated" || model.alignment === "uncensored",
      ).length,
  );
  const minimumMemory = computed(() => {
    const memory = models.value
      .map(
        (model) => minimumHardwareRequirement(model, precision.value)?.memoryGb,
      )
      .filter((value): value is number => value !== undefined);
    return memory.length > 0 ? Math.min(...memory) : 0;
  });
  return {
    staleCount,
    lowSampleCount,
    bestCyber,
    unrestrictedCount,
    minimumMemory,
  };
}
