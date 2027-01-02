import type {
  EvidenceObservation,
  FieldEvidence,
  ModelEvidence,
  ModelSummary,
} from "@model-atlas/shared";
import evidence from "./openModelEvidence.json";

export const openModelObservations =
  evidence.observations as EvidenceObservation[];

function observationFor(
  model: ModelSummary,
  metric: string,
): EvidenceObservation | undefined {
  return openModelObservations.find(
    (row) => row.subjectKey === model.huggingFaceId && row.metric === metric,
  );
}

function field(
  name: FieldEvidence["field"],
  observation: EvidenceObservation | undefined,
): FieldEvidence {
  if (!observation) {
    return {
      field: name,
      state: "no_evidence",
      applied: false,
      observationId: null,
      observedValue: null,
      confidence: null,
      lastConfirmedAt: null,
      isStale: false,
    };
  }
  return {
    field: name,
    state: "pending_review",
    applied: false,
    observationId: observation.id,
    observedValue: observation.value,
    confidence: observation.confidence,
    lastConfirmedAt: observation.lastConfirmedAt,
    isStale: observation.isStale,
  };
}

export function catalogEvidenceFor(model: ModelSummary): ModelEvidence {
  return {
    modelSlug: model.slug,
    fields: [
      field("license", observationFor(model, "model-card.license")),
      field("alignment", undefined),
      field(
        "parameterCountBillion",
        observationFor(model, "model-card.parameters") ??
          observationFor(model, "weights-metadata.parameters"),
      ),
    ],
  };
}
