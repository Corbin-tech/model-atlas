import { connectorCitation, publicCitation } from "../domain/citations";
import { and, count, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import {
  isEvidenceStale,
  type EvidenceObservation,
  type ObservationFilter,
  type ObservationPage,
} from "@model-atlas/shared";
import type { Database } from "./client";
import { latestReviews } from "./evidenceReviews";
import {
  evidenceReviews,
  evidenceSources,
  observations,
  sourceDocuments,
} from "./schema";

const isCurrent = sql<boolean>`(${observations.withdrawnAt} is null and not exists (
  select 1 from observations newer
  where newer.subject_type = ${observations.subjectType}
    and newer.subject_key = ${observations.subjectKey}
    and newer.metric = ${observations.metric}
    and newer.methodology_key = ${observations.methodologyKey}
    and (newer.created_at, newer.id) > (${observations.createdAt}, ${observations.id})
))`;

async function selectObservations(
  db: Database,
  conditions: (SQL | undefined)[],
  reviewState?: ObservationFilter["reviewState"],
  page?: { limit: number; offset: number },
): Promise<ObservationPage> {
  const review = latestReviews(db, evidenceReviews.observationId);
  const where = and(
    ...conditions,
    reviewState &&
      sql`coalesce(${review.decision}, 'unreviewed') = ${reviewState}`,
  );
  const query = db
    .select({
      observation: observations,
      document: {
        url: sourceDocuments.url,
        contentHash: sourceDocuments.contentHash,
        fetchedAt: sourceDocuments.fetchedAt,
      },
      source: evidenceSources,
      review: {
        decision: review.decision,
        reviewedAt: review.reviewedAt,
        evidenceUrl: review.evidenceUrl,
      },
      isCurrent,
    })
    .from(observations)
    .innerJoin(
      sourceDocuments,
      eq(observations.sourceDocumentId, sourceDocuments.id),
    )
    .innerJoin(
      evidenceSources,
      eq(sourceDocuments.sourceId, evidenceSources.id),
    )
    .leftJoin(review, eq(review.targetId, observations.id))
    .where(where)
    .orderBy(desc(observations.createdAt), desc(observations.id));
  const rows = await (page
    ? query.limit(page.limit).offset(page.offset)
    : query);
  const total = page
    ? ((
        await db
          .select({ value: count() })
          .from(observations)
          .innerJoin(
            sourceDocuments,
            eq(observations.sourceDocumentId, sourceDocuments.id),
          )
          .innerJoin(
            evidenceSources,
            eq(sourceDocuments.sourceId, evidenceSources.id),
          )
          .leftJoin(review, eq(review.targetId, observations.id))
          .where(where)
      )[0]?.value ?? 0)
    : rows.length;
  const now = new Date();
  return {
    total,
    items: rows.map(({ observation, document, source, ...row }) => ({
      id: observation.id,
      subjectType: observation.subjectType,
      subjectKey: observation.subjectKey,
      metric: observation.metric,
      value: observation.value,
      unit: observation.unit,
      confidence: observation.confidence,
      status: observation.status,
      observedAt: observation.observedAt.toISOString(),
      lastConfirmedAt: observation.lastConfirmedAt.toISOString(),
      withdrawnAt: observation.withdrawnAt?.toISOString() ?? null,
      isCurrent: row.isCurrent,
      isStale: isEvidenceStale(observation.lastConfirmedAt, now),
      reviewState: row.review?.decision ?? "unreviewed",
      reviewedAt: row.review?.reviewedAt.toISOString() ?? null,
      reviewEvidenceUrl: publicCitation(row.review?.evidenceUrl),
      basis: extractionBasis(observation.metadata),
      sourceKey: source.key,
      sourceName: source.name,
      sourceUrl: connectorCitation(source.key, document.url),
      sourceLicense: source.license,
      parserVersion: observation.parserVersion,
      contentHash: document.contentHash,
      fetchedAt: document.fetchedAt.toISOString(),
    })),
  };
}

function extractionBasis(metadata: unknown): string | null {
  return metadata !== null &&
    typeof metadata === "object" &&
    "basis" in metadata &&
    typeof metadata.basis === "string"
    ? metadata.basis
    : null;
}

export function findObservations(
  db: Database,
  filter: ObservationFilter,
): Promise<ObservationPage> {
  return selectObservations(
    db,
    [
      filter.subjectKey
        ? eq(observations.subjectKey, filter.subjectKey)
        : undefined,
      filter.metric ? eq(observations.metric, filter.metric) : undefined,
      filter.sourceKey ? eq(evidenceSources.key, filter.sourceKey) : undefined,
      filter.currentOnly ? isCurrent : undefined,
    ],
    filter.reviewState,
    filter,
  );
}

/** Every stored reading of the metrics, newest first, for the catalog gate. */
export async function observationHistory(
  db: Database,
  subjectKeys: string[],
  metrics: string[],
): Promise<EvidenceObservation[]> {
  if (subjectKeys.length === 0) return [];
  const { items } = await selectObservations(db, [
    eq(observations.subjectType, "model"),
    eq(evidenceSources.key, "huggingface-models"),
    eq(observations.methodologyKey, "huggingface-models"),
    inArray(observations.subjectKey, subjectKeys),
    inArray(observations.metric, metrics),
  ]);
  return items;
}

/** Current rows for a repository and for listings that declare its ID. */
export async function currentModelObservations(
  db: Database,
  huggingFaceId: string,
  appliedIds: string[] = [],
): Promise<EvidenceObservation[]> {
  if (!huggingFaceId || huggingFaceId.startsWith("unreviewed/")) return [];
  const { items } = await selectObservations(db, [
    eq(observations.subjectType, "model"),
    eq(evidenceSources.key, observations.methodologyKey),
    appliedIds.length
      ? sql`(${isCurrent} or ${inArray(observations.id, appliedIds)})`
      : isCurrent,
    sql`(${observations.methodologyKey} = 'huggingface-models' and ${observations.subjectKey} = ${huggingFaceId}
      or ${observations.methodologyKey} = 'openrouter-models' and ${observations.subjectKey} in (
        select identity.subject_key from observations identity
        join source_documents doc on doc.id=identity.source_document_id
        join evidence_sources src on src.id=doc.source_id
        where identity.metric = 'openrouter.identity'
          and src.key='openrouter-models' and identity.methodology_key=src.key
          and identity.subject_type='model' and identity.value->>'isOpenWeight'='true'
          and (select decision from evidence_reviews where observation_id=identity.id
            order by reviewed_at desc,id desc limit 1) is distinct from 'rejected'
          and identity.value->>'huggingFaceId' = ${huggingFaceId}
          and identity.withdrawn_at is null
          and not exists (
            select 1 from observations newer
            where newer.metric = identity.metric and newer.methodology_key=identity.methodology_key and newer.subject_type=identity.subject_type
              and newer.subject_key = identity.subject_key
              and (newer.created_at, newer.id) > (identity.created_at, identity.id)
          )
      ))`,
  ]);
  return items;
}
