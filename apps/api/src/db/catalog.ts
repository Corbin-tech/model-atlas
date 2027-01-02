import { desc } from "drizzle-orm";
import type {
  CatalogSnapshot,
  ModelSummary,
  ProviderOffer,
  ReleasePoint,
} from "@model-atlas/shared";
import {
  alignmentSchema,
  hardwareRequirementsSchema,
  intelligenceBenchmark,
  nicheFitsSchema,
  parameterCountSourceSchema,
} from "@model-atlas/shared";
import type { CatalogReader } from "../domain/catalog";
import {
  catalogMetrics,
  withReviewedEvidence,
} from "../domain/catalogEvidence";
import type { Database } from "./client";
import { observationHistory } from "./observationQuery";
import {
  modelReleases,
  models,
  providerOffers,
  type ModelRow,
  type ProviderOfferRow,
} from "./schema";

function toModel(row: ModelRow): ModelSummary {
  return {
    slug: row.slug,
    name: row.name,
    creator: row.creator,
    country: row.country,
    modality: row.modality,
    openWeights: row.openWeights,
    huggingFaceId: row.huggingFaceId ?? `unreviewed/${row.slug}`,
    license: row.license ?? "unreviewed",
    alignment: alignmentSchema.parse(row.alignment ?? "unknown"),
    parameterCountBillion: row.parameterCountBillion,
    parameterCountSource:
      row.parameterCountBillion === null
        ? null
        : (parameterCountSourceSchema.safeParse(row.parameterCountSource)
            .data ?? "model-card"),
    contextWindowTokens: row.contextWindowTokens,
    hardwareRequirements: hardwareRequirementsSchema.parse(
      row.hardwareRequirements ?? [],
    ),
    nicheFits: nicheFitsSchema.parse(row.nicheFits ?? []),
    intelligenceIndex: row.intelligenceIndex,
    codingIndex: row.codingIndex,
    safetyIndex: row.safetyIndex,
    cyberIndex: row.cyberIndex,
    decisionIndex: row.decisionIndex,
    costPerTaskUsd: row.costPerTaskUsd,
    timePerTaskMinutes: row.timePerTaskMinutes,
    outputTokensPerTask: row.outputTokensPerTask,
    sampleCount: row.sampleCount,
    measuredAt: row.measuredAt.toISOString(),
    staleAfter: row.staleAfter.toISOString(),
  };
}

function toOffer(row: ProviderOfferRow): ProviderOffer {
  return {
    provider: row.provider,
    modelSlug: row.modelSlug,
    inputPricePerMillionUsd: row.inputPricePerMillionUsd,
    outputPricePerMillionUsd: row.outputPricePerMillionUsd,
    contextWindowTokens: row.contextWindowTokens,
    throughputTokensPerSecond: row.throughputTokensPerSecond,
    latencyMilliseconds: row.latencyMilliseconds,
    regionCount: row.regionCount,
    measuredAt: row.measuredAt.toISOString(),
  };
}

function toRelease(row: typeof modelReleases.$inferSelect): ReleasePoint {
  return {
    releaseSlug: row.releaseSlug,
    creator: row.creator,
    releasedAt: row.releasedAt,
    intelligenceIndex: row.intelligenceIndex,
    costPerTaskUsd: row.costPerTaskUsd,
  };
}

export class PostgresCatalogReader implements CatalogReader {
  constructor(private readonly db: Database) {}

  async snapshot(): Promise<CatalogSnapshot> {
    const [modelRows, offerRows, releaseRows] = await Promise.all([
      this.db.select().from(models).orderBy(desc(models.intelligenceIndex)),
      this.db.select().from(providerOffers),
      this.db.select().from(modelReleases),
    ]);
    const stored = modelRows.map(toModel);
    const history = await observationHistory(
      this.db,
      modelRows.flatMap((row) =>
        row.huggingFaceId ? [row.huggingFaceId] : [],
      ),
      catalogMetrics,
    );
    const reviewed = stored.map((model) =>
      withReviewedEvidence(model, history),
    );
    return {
      models: reviewed.map((row) => row.model),
      evidence: reviewed.map((row) => row.evidence),
      providers: offerRows.map(toOffer),
      releases: releaseRows.map(toRelease),
      benchmark: intelligenceBenchmark,
      generatedAt: new Date().toISOString(),
    };
  }
}
