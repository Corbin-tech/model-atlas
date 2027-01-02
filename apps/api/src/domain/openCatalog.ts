import {
  catalogSnapshotSchema,
  estimateHardwareRequirements,
  modelSummarySchema,
  type CatalogSnapshot,
  type ModelSummary,
} from "@model-atlas/shared";
import snapshot from "./openModels.json";
import { catalogEvidenceFor } from "./openCatalogEvidence";

export function hardwareForParameterCount(
  parameterCountBillion: number | null,
): ModelSummary["hardwareRequirements"] {
  return parameterCountBillion === null
    ? []
    : estimateHardwareRequirements(parameterCountBillion);
}

export const openModels: ModelSummary[] = snapshot.models.map((model) => {
  const parsed = modelSummarySchema.parse(model);
  return {
    ...parsed,
    hardwareRequirements: hardwareForParameterCount(
      parsed.parameterCountBillion,
    ),
  };
});

export function openCatalog(): CatalogSnapshot {
  return catalogSnapshotSchema.parse({
    models: openModels,
    providers: [],
    releases: [],
    benchmark: {
      name: "Atlas Intelligence Index",
      version: "unscored",
      evaluations: ["no-approved-composite-score"],
    },
    evidence: openModels.map((model) => catalogEvidenceFor(model)),
    generatedAt: snapshot.generatedAt,
  });
}
