import { connectorCitation } from "../domain/citations";
import { count, desc, eq, max } from "drizzle-orm";
import {
  isEvidenceStale,
  type EvidenceChange,
  type EvidenceOverview,
  type EvidenceReviewInput,
  type EvidenceSourceStatus,
  type ObservationFilter,
  type ObservationPage,
} from "@model-atlas/shared";
import type { EvidenceReader, ModelEvidenceRows } from "../domain/evidence";
import type { Database } from "./client";
import { benchmarkEvidenceFor } from "./evidence";
import { recordReview } from "./evidenceReviews";
import { currentModelObservations, findObservations } from "./observationQuery";
import {
  evidenceChanges,
  evidenceSources,
  ingestionJobs,
  observations,
  sourceDocuments,
  sourceFetches,
} from "./schema";

export class PostgresEvidenceReader implements EvidenceReader {
  constructor(private readonly db: Database) {}

  observations(filter: ObservationFilter): Promise<ObservationPage> {
    return findObservations(this.db, filter);
  }

  async forModel(
    model: {
      slug: string;
      huggingFaceId: string;
    },
    appliedIds: string[] = [],
  ): Promise<ModelEvidenceRows> {
    const [rows, benchmarks] = await Promise.all([
      currentModelObservations(this.db, model.huggingFaceId, appliedIds),
      benchmarkEvidenceFor(this.db, model.slug),
    ]);
    return { observations: rows, benchmarks };
  }

  review(input: EvidenceReviewInput): Promise<string | null> {
    return recordReview(this.db, input);
  }

  async overview(): Promise<EvidenceOverview> {
    const [sources, changes, recent] = await Promise.all([
      this.sources(),
      this.changes(),
      this.observations({ currentOnly: false, limit: 12, offset: 0 }),
    ]);
    return {
      sources,
      changes,
      observations: recent.items,
      generatedAt: new Date().toISOString(),
    };
  }

  private async sources(): Promise<EvidenceSourceStatus[]> {
    const [sources, fetches, jobs, documents, observed] = await Promise.all([
      this.db.select().from(evidenceSources).orderBy(evidenceSources.key),
      this.db
        .selectDistinctOn([sourceFetches.sourceId], {
          sourceId: sourceFetches.sourceId,
          fetchedAt: sourceFetches.fetchedAt,
          contentHash: sourceDocuments.contentHash,
        })
        .from(sourceFetches)
        .innerJoin(
          sourceDocuments,
          eq(sourceFetches.sourceDocumentId, sourceDocuments.id),
        )
        .orderBy(sourceFetches.sourceId, desc(sourceFetches.fetchedAt)),
      this.db
        .selectDistinctOn([ingestionJobs.connectorKey], {
          connectorKey: ingestionJobs.connectorKey,
          status: ingestionJobs.status,
          finishedAt: ingestionJobs.finishedAt,
        })
        .from(ingestionJobs)
        .orderBy(
          ingestionJobs.connectorKey,
          desc(ingestionJobs.finishedAt),
          desc(ingestionJobs.queuedAt),
        ),
      this.db
        .select({ sourceId: sourceDocuments.sourceId, value: count() })
        .from(sourceDocuments)
        .groupBy(sourceDocuments.sourceId),
      this.db
        .select({
          sourceId: sourceDocuments.sourceId,
          value: count(),
          latest: max(observations.observedAt),
        })
        .from(observations)
        .innerJoin(
          sourceDocuments,
          eq(observations.sourceDocumentId, sourceDocuments.id),
        )
        .groupBy(sourceDocuments.sourceId),
    ]);
    const fetchBySource = new Map(fetches.map((row) => [row.sourceId, row]));
    const jobByConnector = new Map(jobs.map((row) => [row.connectorKey, row]));
    const documentsBySource = new Map(
      documents.map((row) => [row.sourceId, row.value]),
    );
    const observedBySource = new Map(
      observed.map((row) => [row.sourceId, row]),
    );
    return sources.map((source) => {
      const fetched = fetchBySource.get(source.id);
      const job = jobByConnector.get(source.key);
      const observation = observedBySource.get(source.id);
      return {
        key: source.key,
        name: source.name,
        sourceType: source.sourceType,
        permissionBasis: source.permissionBasis,
        license: source.license,
        trustTier: source.trustTier,
        parserVersion: source.parserVersion,
        url: connectorCitation(source.key, source.url),
        lastFetchedAt: fetched?.fetchedAt.toISOString() ?? null,
        lastAttemptAt: job?.finishedAt?.toISOString() ?? null,
        lastObservationChangeAt: observation?.latest?.toISOString() ?? null,
        isStale: fetched ? isEvidenceStale(fetched.fetchedAt) : true,
        latestContentHash: fetched?.contentHash ?? null,
        documentCount: documentsBySource.get(source.id) ?? 0,
        observationCount: observation?.value ?? 0,
        lastJobStatus: job?.status ?? null,
      };
    });
  }

  private async changes(): Promise<EvidenceChange[]> {
    const rows = await this.db
      .select({ change: evidenceChanges, sourceName: evidenceSources.name })
      .from(evidenceChanges)
      .innerJoin(
        sourceDocuments,
        eq(evidenceChanges.sourceDocumentId, sourceDocuments.id),
      )
      .innerJoin(
        evidenceSources,
        eq(sourceDocuments.sourceId, evidenceSources.id),
      )
      .orderBy(desc(evidenceChanges.firstSeenAt))
      .limit(12);
    return rows.map(({ change, sourceName }) => ({
      id: change.id,
      subjectType: change.subjectType,
      subjectKey: change.subjectKey,
      field: change.field,
      previousValue: change.previousValue,
      nextValue: change.nextValue,
      firstSeenAt: change.firstSeenAt.toISOString(),
      sourceName,
    }));
  }
}
