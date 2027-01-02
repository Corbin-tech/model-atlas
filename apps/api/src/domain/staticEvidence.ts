import type {
  EvidenceOverview,
  EvidenceSourceStatus,
  ObservationFilter,
  ObservationPage,
} from "@model-atlas/shared";
import type { EvidenceReader, ModelEvidenceRows } from "./evidence";
import { openModelObservations } from "./openCatalogEvidence";
import snapshot from "./openModels.json";

function sourceStatus(
  key: string,
  name: string,
  sourceType: string,
  parserVersion: string,
): EvidenceSourceStatus {
  const rows = openModelObservations.filter((row) => row.sourceKey === key);
  return {
    key,
    name,
    sourceType,
    permissionBasis: "open_license",
    license: "repository-declared-permissive",
    trustTier:
      key === "weights-metadata"
        ? "derived-from-weights-metadata"
        : "author-declared-card",
    parserVersion,
    url: null,
    lastFetchedAt: snapshot.generatedAt,
    lastAttemptAt: snapshot.generatedAt,
    lastObservationChangeAt: snapshot.generatedAt,
    isStale: false,
    latestContentHash: null,
    documentCount: rows.length,
    observationCount: rows.length,
    lastJobStatus: "succeeded",
  };
}

const sources: EvidenceSourceStatus[] = [
  sourceStatus(
    "model-card",
    "Model repository card",
    "primary_page",
    "model-card-v1",
  ),
  sourceStatus(
    "weights-metadata",
    "Weights metadata",
    "derived-from-weights-metadata",
    "weights-metadata-v1",
  ),
];

export class StaticEvidenceReader implements EvidenceReader {
  overview(): Promise<EvidenceOverview> {
    return Promise.resolve({
      sources,
      changes: [],
      observations: openModelObservations.slice(0, 12),
      generatedAt: snapshot.generatedAt,
    });
  }

  observations(filter: ObservationFilter): Promise<ObservationPage> {
    const items = openModelObservations.filter((row) => {
      if (filter.subjectKey && row.subjectKey !== filter.subjectKey)
        return false;
      if (filter.metric && row.metric !== filter.metric) return false;
      if (filter.sourceKey && row.sourceKey !== filter.sourceKey) return false;
      if (filter.reviewState && row.reviewState !== filter.reviewState)
        return false;
      return true;
    });
    return Promise.resolve({
      items: items.slice(filter.offset, filter.offset + filter.limit),
      total: items.length,
    });
  }

  forModel(model: {
    slug: string;
    huggingFaceId: string;
  }): Promise<ModelEvidenceRows> {
    return Promise.resolve({
      observations: openModelObservations.filter(
        (row) => row.subjectKey === model.huggingFaceId,
      ),
      benchmarks: [],
    });
  }

  review(): Promise<string | null> {
    return Promise.resolve(null);
  }
}
