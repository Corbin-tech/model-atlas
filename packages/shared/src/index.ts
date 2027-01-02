import { z } from "zod";
import { modelEvidenceSchema } from "./evidence";

export const modalitySchema = z.enum(["text", "multimodal"]);
export type Modality = z.infer<typeof modalitySchema>;

export const alignmentSchema = z.enum([
  "base",
  "aligned",
  "abliterated",
  "uncensored",
  "unknown",
]);
export type Alignment = z.infer<typeof alignmentSchema>;

export const alignmentLabels: Record<Alignment, string> = {
  base: "Base",
  aligned: "Aligned",
  abliterated: "Abliterated",
  uncensored: "Uncensored",
  unknown: "Unreviewed",
};

export const nicheKeySchema = z.enum([
  "cyber",
  "coding",
  "reasoning",
  "agents",
  "multimodal",
  "local",
]);
export type NicheKey = z.infer<typeof nicheKeySchema>;

export const nicheLabels: Record<NicheKey, string> = {
  cyber: "Cyber",
  coding: "Coding",
  reasoning: "Reasoning",
  agents: "Agents",
  multimodal: "Multimodal",
  local: "Local / edge",
};

export const parameterCountSourceSchema = z.enum([
  "model-card",
  "derived-from-weights-metadata",
]);
export type ParameterCountSource = z.infer<typeof parameterCountSourceSchema>;

export const parameterCountSourceLabels: Record<ParameterCountSource, string> =
  {
    "model-card": "sourced",
    "derived-from-weights-metadata": "derived from weights metadata",
  };

function threeSignificantFigures(value: number): string {
  const text = value.toPrecision(3);
  if (!text.includes("e") && !text.includes("E")) return text;
  return Number(text).toString();
}

/** Display-only rounding. Catalog data keeps the full stored figure. */
export function formatParameterCount(billion: number): string {
  if (!Number.isFinite(billion) || billion <= 0) return "unknown";
  if (billion < 1) return `${threeSignificantFigures(billion * 1000)}M`;
  const text = threeSignificantFigures(billion);
  if (billion < 10 && !text.includes(".")) return `${text}.0B`;
  return `${text}B`;
}

export function exactParameterCountLabel(billion: number): string {
  return `${billion}B exact`;
}

export const hardwareRequirementSchema = z.object({
  precision: z.enum(["bf16", "int8", "int4"]),
  memoryGb: z.number().positive(),
  setup: z.string().min(1),
  note: z.string().min(1),
});
export type HardwareRequirement = z.infer<typeof hardwareRequirementSchema>;
export const hardwareRequirementsSchema = z.array(hardwareRequirementSchema);

export const nicheFitSchema = z.object({
  niche: nicheKeySchema,
  score: z.number().min(0).max(100),
});
export type NicheFit = z.infer<typeof nicheFitSchema>;
export const nicheFitsSchema = z.array(nicheFitSchema);

export const benchmarkVersionSchema = z.object({
  name: z.string().min(1),
  version: z.string().min(1),
  evaluations: z.array(z.string().min(1)).min(1),
});
export type BenchmarkVersion = z.infer<typeof benchmarkVersionSchema>;

export const modelSummarySchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  creator: z.string().min(1),
  country: z.string().min(1),
  modality: modalitySchema,
  openWeights: z.boolean(),
  huggingFaceId: z.string().min(1),
  license: z.string().min(1),
  alignment: alignmentSchema,
  parameterCountBillion: z.number().positive().nullable(),
  parameterCountSource: parameterCountSourceSchema.nullable(),
  contextWindowTokens: z.number().int().positive().nullable(),
  hardwareRequirements: z.array(hardwareRequirementSchema),
  nicheFits: z.array(nicheFitSchema),
  intelligenceIndex: z.number().min(0).max(100).nullable(),
  codingIndex: z.number().min(0).max(100).nullable(),
  safetyIndex: z.number().min(0).max(100).nullable(),
  cyberIndex: z.number().min(0).max(100).nullable(),
  decisionIndex: z.number().min(0).max(100).nullable(),
  costPerTaskUsd: z.number().nonnegative().nullable(),
  timePerTaskMinutes: z.number().nonnegative().nullable(),
  outputTokensPerTask: z.number().int().positive().nullable(),
  sampleCount: z.number().int().positive().nullable(),
  measuredAt: z.iso.datetime(),
  staleAfter: z.iso.datetime(),
});
export type ModelSummary = z.infer<typeof modelSummarySchema>;

export const providerOfferSchema = z.object({
  provider: z.string().min(1),
  modelSlug: z.string().min(1),
  inputPricePerMillionUsd: z.number().nonnegative(),
  outputPricePerMillionUsd: z.number().nonnegative(),
  contextWindowTokens: z.number().int().positive(),
  throughputTokensPerSecond: z.number().positive(),
  latencyMilliseconds: z.number().positive(),
  regionCount: z.number().int().positive(),
  measuredAt: z.iso.datetime(),
});
export type ProviderOffer = z.infer<typeof providerOfferSchema>;

export const releasePointSchema = z.object({
  releaseSlug: z.string().min(1),
  creator: z.string().min(1),
  releasedAt: z.iso.date(),
  intelligenceIndex: z.number().min(0).max(100),
  costPerTaskUsd: z.number().nonnegative(),
});
export type ReleasePoint = z.infer<typeof releasePointSchema>;

export const catalogSnapshotSchema = z.object({
  models: z.array(modelSummarySchema),
  providers: z.array(providerOfferSchema),
  releases: z.array(releasePointSchema),
  benchmark: benchmarkVersionSchema,
  evidence: z.array(modelEvidenceSchema),
  generatedAt: z.iso.datetime(),
});
export type CatalogSnapshot = z.infer<typeof catalogSnapshotSchema>;

export const modelFilterSchema = z.object({
  query: z.string().trim().max(80).optional(),
  alignment: z
    .enum(["all", "base", "aligned", "abliterated", "uncensored", "unknown"])
    .default("all"),
  modality: z.enum(["all", "text", "multimodal"]).default("all"),
  creator: z.string().trim().max(80).optional(),
});
export type ModelFilter = z.input<typeof modelFilterSchema>;

export function isKnownNumber(
  value: number | null | undefined,
): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function isLowSample(model: Pick<ModelSummary, "sampleCount">): boolean {
  return isKnownNumber(model.sampleCount) && model.sampleCount < 30;
}

export function minimumHardwareRequirement(
  model: Pick<ModelSummary, "hardwareRequirements">,
  precision = "any",
): HardwareRequirement | null {
  return (
    model.hardwareRequirements
      .filter((row) => precision === "any" || row.precision === precision)
      .sort((left, right) => left.memoryGb - right.memoryGb)[0] ?? null
  );
}

export function topNicheFit(
  model: Pick<ModelSummary, "nicheFits">,
): NicheFit | null {
  return (
    [...model.nicheFits].sort((left, right) => right.score - left.score)[0] ??
    null
  );
}

export interface NicheLeader {
  niche: NicheKey;
  model: ModelSummary;
  fit: NicheFit;
  hardware: HardwareRequirement | null;
}

export function nicheLeaders(
  models: ModelSummary[],
  precision = "any",
): NicheLeader[] {
  return nicheKeySchema.options
    .map((niche) => {
      let best: { model: ModelSummary; fit: NicheFit } | null = null;
      for (const model of models) {
        const fit = model.nicheFits.find((item) => item.niche === niche);
        if (!fit) continue;
        if (!best || fit.score > best.fit.score) best = { model, fit };
      }
      return best
        ? {
            niche,
            model: best.model,
            fit: best.fit,
            hardware: minimumHardwareRequirement(best.model, precision),
          }
        : null;
    })
    .filter((leader): leader is NicheLeader => leader !== null);
}

export function costPerIntelligencePoint(
  model: Pick<ModelSummary, "costPerTaskUsd" | "intelligenceIndex">,
): number {
  if (
    !isKnownNumber(model.costPerTaskUsd) ||
    !isKnownNumber(model.intelligenceIndex) ||
    model.intelligenceIndex === 0
  )
    return Number.POSITIVE_INFINITY;
  return model.costPerTaskUsd / model.intelligenceIndex;
}

export { filterModels, paretoFrontier, shortlist } from "./comparison";
export {
  estimateHardwareRequirements,
  hardwareEstimateFormula,
  hardwareEstimateSummary,
} from "./hardwareEstimate";
export * from "./evidence";

export const intelligenceBenchmark: BenchmarkVersion = {
  name: "Atlas Intelligence Index",
  version: "unscored",
  evaluations: ["no-approved-composite-score"],
};
