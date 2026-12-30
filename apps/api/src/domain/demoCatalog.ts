import type {
  CatalogSnapshot,
  ProviderOffer,
  ReleasePoint,
} from "@model-atlas/shared";
import { intelligenceBenchmark } from "@model-atlas/shared";
import { withReviewedEvidence } from "./catalogEvidence";
import { demoOpenModels } from "./demoOpenModels";

const measuredAt = "2026-12-01T00:00:00.000Z";

export const demoProviderOffers: ProviderOffer[] = [
  {
    provider: "OpenRouter",
    modelSlug: "qwen3-4b-instruct",
    inputPricePerMillionUsd: 0.08,
    outputPricePerMillionUsd: 0.28,
    contextWindowTokens: 262144,
    throughputTokensPerSecond: 118,
    latencyMilliseconds: 410,
    regionCount: 6,
    measuredAt,
  },
  {
    provider: "TogetherGrid",
    modelSlug: "mistral-small-31-24b",
    inputPricePerMillionUsd: 0.18,
    outputPricePerMillionUsd: 0.54,
    contextWindowTokens: 131072,
    throughputTokensPerSecond: 82,
    latencyMilliseconds: 540,
    regionCount: 4,
    measuredAt,
  },
  {
    provider: "TogetherGrid",
    modelSlug: "qwen25-coder-32b-instruct",
    inputPricePerMillionUsd: 0.42,
    outputPricePerMillionUsd: 1.1,
    contextWindowTokens: 131072,
    throughputTokensPerSecond: 96,
    latencyMilliseconds: 510,
    regionCount: 4,
    measuredAt,
  },
  {
    provider: "OpenRouter",
    modelSlug: "deepseek-r1-distill-qwen-32b",
    inputPricePerMillionUsd: 0.35,
    outputPricePerMillionUsd: 0.9,
    contextWindowTokens: 131072,
    throughputTokensPerSecond: 74,
    latencyMilliseconds: 620,
    regionCount: 5,
    measuredAt,
  },
];

export const demoReleasePoints: ReleasePoint[] = [
  {
    releaseSlug: "mistral-small-31-24b",
    creator: "Mistral AI",
    releasedAt: "2026-07-01",
    intelligenceIndex: 67,
    costPerTaskUsd: 0.19,
  },
  {
    releaseSlug: "qwen3-4b-instruct",
    creator: "Qwen",
    releasedAt: "2026-08-14",
    intelligenceIndex: 58,
    costPerTaskUsd: 0.04,
  },
  {
    releaseSlug: "qwen25-coder-32b-instruct",
    creator: "Qwen",
    releasedAt: "2026-09-20",
    intelligenceIndex: 71,
    costPerTaskUsd: 0.28,
  },
  {
    releaseSlug: "deepseek-r1-distill-qwen-32b",
    creator: "DeepSeek",
    releasedAt: "2026-10-11",
    intelligenceIndex: 78,
    costPerTaskUsd: 0.31,
  },
];

export function demoCatalog(): CatalogSnapshot {
  return {
    models: demoOpenModels,
    providers: demoProviderOffers,
    releases: demoReleasePoints,
    benchmark: intelligenceBenchmark,
    evidence: demoOpenModels.map(
      (model) => withReviewedEvidence(model, []).evidence,
    ),
    generatedAt: measuredAt,
  };
}
