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

export interface ShortlistOptions {
  hideUnknownMemory?: boolean;
  hideUnknownCost?: boolean;
}

export function shortlist(
  models: ModelSummary[],
  precision: string,
  memory: number,
  budget: number,
  options: ShortlistOptions = {},
) {
  return models.filter((model) => {
    if (budget !== Infinity) {
      if (model.costPerTaskUsd === null) {
        if (options.hideUnknownCost) return false;
      } else if (model.costPerTaskUsd > budget) {
        return false;
      }
    }
    if (precision === "any" && memory === Infinity) return true;
    if (model.hardwareRequirements.length === 0)
      return options.hideUnknownMemory !== true;
    return model.hardwareRequirements.some(
      (row) =>
        (precision === "any" || row.precision === precision) &&
        row.memoryGb <= memory,
    );
  });
}

export function paretoFrontier(models: ModelSummary[]): ModelSummary[] {
  // Models without a sourced cost and score cannot enter the frontier.
  const scored = models.filter(
    (model) =>
      model.costPerTaskUsd !== null && model.intelligenceIndex !== null,
  );
  // Visit the strongest at each price first. Keep every exact tie.
  let bestScore = -Infinity;
  let bestCost = Infinity;
  return [...scored]
    .sort(
      (a, b) =>
        (a.costPerTaskUsd ?? 0) - (b.costPerTaskUsd ?? 0) ||
        (b.intelligenceIndex ?? 0) - (a.intelligenceIndex ?? 0),
    )
    .filter((model) => {
      const score = model.intelligenceIndex ?? -Infinity;
      const cost = model.costPerTaskUsd ?? Infinity;
      if (score > bestScore) {
        bestScore = score;
        bestCost = cost;
        return true;
      }
      return score === bestScore && cost === bestCost;
    });
}
