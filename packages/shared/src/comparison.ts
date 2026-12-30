import type { ModelSummary, ModelFilter } from "./index";

export function filterModels(
  models: ModelSummary[],
  filter: ModelFilter,
): ModelSummary[] {
  const query = filter.query?.trim().toLowerCase();
  return models.filter((model) => {
    if (!model.openWeights) return false;
    if (
      filter.alignment &&
      filter.alignment !== "all" &&
      model.alignment !== filter.alignment
    )
      return false;
    if (
      filter.modality &&
      filter.modality !== "all" &&
      model.modality !== filter.modality
    )
      return false;
    if (filter.creator && model.creator !== filter.creator) return false;
    if (
      query &&
      !`${model.name} ${model.creator} ${model.huggingFaceId} ${model.license}`
        .toLowerCase()
        .includes(query)
    )
      return false;
    return true;
  });
}

export function shortlist(
  models: ModelSummary[],
  precision: string,
  memory: number,
  budget: number,
) {
  return models.filter(
    (model) =>
      model.costPerTaskUsd <= budget &&
      ((precision === "any" && memory === Infinity) ||
        model.hardwareRequirements.some(
          (row) =>
            (precision === "any" || row.precision === precision) &&
            row.memoryGb <= memory,
        )),
  );
}

export function paretoFrontier(models: ModelSummary[]): ModelSummary[] {
  // Visit the strongest at each price first. Keep every exact tie.
  let bestScore = -Infinity;
  let bestCost = Infinity;
  return [...models]
    .sort(
      (a, b) =>
        a.costPerTaskUsd - b.costPerTaskUsd ||
        b.intelligenceIndex - a.intelligenceIndex,
    )
    .filter((model) => {
      if (model.intelligenceIndex > bestScore) {
        bestScore = model.intelligenceIndex;
        bestCost = model.costPerTaskUsd;
        return true;
      }
      return (
        model.intelligenceIndex === bestScore &&
        model.costPerTaskUsd === bestCost
      );
    });
}
