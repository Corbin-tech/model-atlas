import type { EvidenceObservation } from "@model-atlas/shared";

/** Synthetic. It does not describe a real model. */
export function observationFixture(
  changes: Partial<EvidenceObservation> = {},
): EvidenceObservation {
  const time = "2026-12-19T00:00:00.000Z";
  return {
    id: "00000000-0000-4000-8000-000000000001",
    subjectType: "model",
    subjectKey: "synthetic/model-7B",
    metric: "huggingface.license",
    value: "mit",
    unit: null,
    confidence: 0.62,
    status: "machine_extracted",
    observedAt: time,
    lastConfirmedAt: time,
    withdrawnAt: null,
    isCurrent: true,
    isStale: false,
    reviewState: "unreviewed",
    reviewedAt: null,
    reviewEvidenceUrl: null,
    basis: "author-tag:license:mit",
    sourceKey: "huggingface-models",
    sourceName: "Synthetic source",
    sourceUrl: "https://source.example/models",
    sourceLicense: "unreviewed",
    parserVersion: "test",
    contentHash: "0".repeat(64),
    fetchedAt: time,
    ...changes,
  };
}
