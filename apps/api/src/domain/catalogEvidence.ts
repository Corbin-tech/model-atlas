import {
  alignmentSchema,
  isEvidenceStale,
  type EvidenceField,
  type EvidenceObservation,
  type FieldEvidence,
  type MarketplaceListing,
  type ModelEvidence,
  type ModelSummary,
} from "@model-atlas/shared";
import { z } from "zod";

/**
 * An approval confirms that Atlas read the source correctly. It does not make
 * a weak extraction strong, so guesses from a repository name (below 0.5)
 * stay visible as evidence but never change the catalog.
 */
export const MIN_CATALOG_CONFIDENCE = 0.6;

const fieldSources = {
  license: { metric: "huggingface.license", value: z.string().min(1) },
  alignment: { metric: "huggingface.alignment", value: alignmentSchema },
  parameterCountBillion: {
    metric: "huggingface.parameters",
    value: z
      .object({ totalBillion: z.number().positive() })
      .transform((value) => value.totalBillion),
  },
} satisfies Record<EvidenceField, { metric: string; value: z.ZodType }>;

export const catalogMetrics = Object.values(fieldSources).map(
  (source) => source.metric,
);

/** The parts of an observation that the gate needs, newest first. */
export type GateObservation = Pick<
  EvidenceObservation,
  | "id"
  | "sourceKey"
  | "subjectKey"
  | "metric"
  | "value"
  | "confidence"
  | "reviewState"
  | "lastConfirmedAt"
  | "withdrawnAt"
>;

function describe(
  field: EvidenceField,
  state: FieldEvidence["state"],
  observation: GateObservation | undefined,
  now: Date,
): FieldEvidence {
  return {
    field,
    state,
    applied: state === "approved" || state === "changed_since_review",
    observationId: observation?.id ?? null,
    observedValue: observation?.value ?? null,
    confidence: observation?.confidence ?? null,
    lastConfirmedAt: observation?.lastConfirmedAt ?? null,
    isStale: observation
      ? isEvidenceStale(new Date(observation.lastConfirmedAt), now)
      : false,
  };
}

function fieldEvidence(
  field: EvidenceField,
  newestFirst: GateObservation[],
  now: Date,
): FieldEvidence {
  const { value } = fieldSources[field];
  const approvedIndex = newestFirst.findIndex(
    (row) =>
      row.reviewState === "approved" &&
      row.confidence >= MIN_CATALOG_CONFIDENCE &&
      value.safeParse(row.value).success,
  );
  const approved = newestFirst[approvedIndex];
  if (approved) {
    const sourceMovedOn = approved.withdrawnAt !== null || approvedIndex > 0;
    return describe(
      field,
      sourceMovedOn ? "changed_since_review" : "approved",
      approved,
      now,
    );
  }
  const current = newestFirst[0];
  if (!current || current.withdrawnAt || current.reviewState === "rejected")
    return describe(field, "no_evidence", undefined, now);
  return describe(
    field,
    current.reviewState === "approved" ? "low_confidence" : "pending_review",
    current,
    now,
  );
}

/** Applies approved evidence to one catalog row and explains each field. */
export function withReviewedEvidence(
  model: ModelSummary,
  newestFirst: GateObservation[],
  now = new Date(),
): { model: ModelSummary; evidence: ModelEvidence } {
  const rowsFor = (field: EvidenceField) =>
    newestFirst.filter(
      (row) =>
        row.sourceKey === "huggingface-models" &&
        !model.huggingFaceId.startsWith("unreviewed/") &&
        row.subjectKey === model.huggingFaceId &&
        row.metric === fieldSources[field].metric,
    );
  const license = fieldEvidence("license", rowsFor("license"), now);
  const alignment = fieldEvidence("alignment", rowsFor("alignment"), now);
  const parameters = fieldEvidence(
    "parameterCountBillion",
    rowsFor("parameterCountBillion"),
    now,
  );
  return {
    model: {
      ...model,
      ...(license.applied && {
        license: fieldSources.license.value.parse(license.observedValue),
      }),
      ...(alignment.applied && {
        alignment: fieldSources.alignment.value.parse(alignment.observedValue),
      }),
      ...(parameters.applied && {
        parameterCountBillion: fieldSources.parameterCountBillion.value.parse(
          parameters.observedValue,
        ),
        parameterCountSource: "model-card",
      }),
    },
    evidence: {
      modelSlug: model.slug,
      fields: [license, alignment, parameters],
    },
  };
}

/** Groups current OpenRouter observations into one entry for each listing. */
export function marketplaceListings(
  observations: EvidenceObservation[],
): MarketplaceListing[] {
  const usable = observations.filter(
    (row) =>
      row.sourceKey === "openrouter-models" &&
      row.isCurrent &&
      row.reviewState !== "rejected",
  );
  const fact = (listingId: string, metric: string) => {
    const row = usable.find(
      (item) => item.subjectKey === listingId && item.metric === metric,
    );
    const value = z.number().nonnegative().safeParse(row?.value);
    if (!row || !value.success) return null;
    return {
      value: value.data,
      observationId: row.id,
      reviewState: row.reviewState,
      lastConfirmedAt: row.lastConfirmedAt,
      isStale: row.isStale,
    };
  };
  return [...new Set(usable.map((row) => row.subjectKey))]
    .sort()
    .map((listingId) => ({
      sourceKey: "openrouter-models",
      listingId,
      scope: "marketplace_listing" as const,
      linkBasis: "source_declared_hugging_face_id" as const,
      inputPricePerMillionUsd: fact(
        listingId,
        "openrouter.input_price_per_million",
      ),
      outputPricePerMillionUsd: fact(
        listingId,
        "openrouter.output_price_per_million",
      ),
      contextWindowTokens: fact(listingId, "openrouter.context_length"),
      unavailable: ["provider", "latency", "throughput", "regions"],
    }));
}
