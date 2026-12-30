import type {
  BenchmarkEvidenceSummary,
  EvidenceObservation,
  EvidenceOverview,
  EvidenceReviewInput,
  ObservationFilter,
  ObservationPage,
} from "@model-atlas/shared";

export interface ModelEvidenceRows {
  observations: EvidenceObservation[];
  benchmarks: BenchmarkEvidenceSummary[];
}

export interface EvidenceReader {
  overview(): Promise<EvidenceOverview>;
  observations(filter: ObservationFilter): Promise<ObservationPage>;
  forModel(
    model: {
      slug: string;
      huggingFaceId: string;
    },
    appliedIds?: string[],
  ): Promise<ModelEvidenceRows>;
  /** Appends a decision. Returns null if the target does not exist. */
  review(input: EvidenceReviewInput): Promise<string | null>;
}

export class EmptyEvidenceReader implements EvidenceReader {
  overview(): Promise<EvidenceOverview> {
    return Promise.resolve({
      sources: [],
      changes: [],
      observations: [],
      generatedAt: new Date().toISOString(),
    });
  }

  observations(): Promise<ObservationPage> {
    return Promise.resolve({ items: [], total: 0 });
  }

  forModel(): Promise<ModelEvidenceRows> {
    return Promise.resolve({ observations: [], benchmarks: [] });
  }

  review(): Promise<string | null> {
    return Promise.resolve(null);
  }
}
