import { createHash } from "node:crypto";
import { and, lt, desc, eq, inArray, sql } from "drizzle-orm";
import type { DatabaseSession } from "../db/client";
import {
  evidenceChanges,
  evidenceSources,
  ingestionJobs,
  observations,
  sourceDocuments,
  sourceFetches,
  type EvidenceSourceRow,
} from "../db/schema";
import type { FetchedJson } from "./http";
import { planObservations, stableStringify } from "./observationPlan";
import type {
  ConnectorManifest,
  ConnectorRunStats,
  ObservationCandidate,
} from "./types";

// PostgreSQL accepts at most 65,535 parameters in one statement.
const ROWS_PER_INSERT = 1_000;

function batches<T>(rows: T[]): T[][] {
  return Array.from(
    { length: Math.ceil(rows.length / ROWS_PER_INSERT) },
    (_, index) =>
      rows.slice(index * ROWS_PER_INSERT, (index + 1) * ROWS_PER_INSERT),
  );
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export async function ensureSource(
  db: DatabaseSession,
  manifest: ConnectorManifest,
): Promise<EvidenceSourceRow> {
  const values = {
    name: manifest.name,
    sourceType: manifest.sourceType,
    url: manifest.url,
    license: manifest.license,
    termsUrl: manifest.termsUrl,
    permissionBasis: manifest.permissionBasis,
    trustTier: manifest.trustTier,
    parserVersion: manifest.parserVersion,
    updatedAt: sql`clock_timestamp()`,
  };
  const [source] = await db
    .insert(evidenceSources)
    .values({ key: manifest.key, issuedRun: 1, ...values })
    .onConflictDoUpdate({
      target: evidenceSources.key,
      set: {
        ...values,
        issuedRun: sql`${evidenceSources.issuedRun}+1`,
        updatedAt: sql`greatest(clock_timestamp(), ${evidenceSources.updatedAt}+interval '1 millisecond')`,
      },
    })
    .returning();
  if (!source) throw new Error(`failed to ensure source ${manifest.key}`);
  return source;
}

async function recordFetch(
  tx: DatabaseSession,
  source: EvidenceSourceRow,
  fetched: FetchedJson,
  fetchedAt: Date,
): Promise<{ documentId: string; isNew: boolean }> {
  const contentHash = sha256(fetched.rawText);
  const [inserted] = await tx
    .insert(sourceDocuments)
    .values({
      sourceId: source.id,
      url: source.url,
      contentHash,
      httpStatus: fetched.status,
      fetchedAt,
      parserVersion: source.parserVersion,
      rawPayload: fetched.payload,
      metadata: { byteLength: Buffer.byteLength(fetched.rawText) },
    })
    .onConflictDoNothing({ target: sourceDocuments.contentHash })
    .returning({ id: sourceDocuments.id });
  const document =
    inserted ??
    (
      await tx
        .select({ id: sourceDocuments.id })
        .from(sourceDocuments)
        .where(eq(sourceDocuments.contentHash, contentHash))
    )[0];
  if (!document) throw new Error("failed to record source document");
  await tx.insert(sourceFetches).values({
    sourceId: source.id,
    sourceDocumentId: document.id,
    httpStatus: fetched.status,
    parserVersion: source.parserVersion,
    fetchedAt,
  });
  return { documentId: document.id, isNew: inserted !== undefined };
}

/**
 * Stores one complete fetch. Call it in a transaction, so that a failure
 * leaves no document, fetch or observation behind.
 */
export async function recordSnapshot(
  tx: DatabaseSession,
  source: EvidenceSourceRow,
  fetched: FetchedJson,
  candidates: ObservationCandidate[],
  fetchedAt: Date,
  closedIds: string[],
): Promise<ConnectorRunStats> {
  // PostgreSQL rechecks the condition after waiting for a concurrent writer.
  // The watermark rolls back with the data if a write fails.
  const [accepted] = await tx
    .update(evidenceSources)
    .set({ appliedRun: source.issuedRun })
    .where(
      and(
        eq(evidenceSources.id, source.id),
        lt(evidenceSources.appliedRun, source.issuedRun),
      ),
    )
    .returning({ id: evidenceSources.id });
  if (!accepted)
    return {
      ...planObservations([], [], source.parserVersion).stats,
      documentsReused: 0,
      entitiesSeen: 0,
      superseded: true,
    };
  const { documentId, isNew } = await recordFetch(
    tx,
    source,
    fetched,
    fetchedAt,
  );
  const latest = await tx
    .selectDistinctOn([
      observations.subjectType,
      observations.subjectKey,
      observations.metric,
    ])
    .from(observations)
    .where(eq(observations.methodologyKey, source.key))
    .orderBy(
      observations.subjectType,
      observations.subjectKey,
      observations.metric,
      desc(observations.createdAt),
      desc(observations.id),
    );
  const plan = planObservations(
    latest,
    candidates,
    source.parserVersion,
    closedIds,
  );
  for (const batch of batches(plan.inserts))
    await tx.insert(observations).values(
      batch.map((candidate) => ({
        ...candidate,
        sourceDocumentId: documentId,
        methodologyKey: source.key,
        status: "machine_extracted" as const,
        parserVersion: source.parserVersion,
        observedAt: fetchedAt,
        validAt: fetchedAt,
        lastConfirmedAt: fetchedAt,
        // The default is the transaction start, which can precede the lock.
        createdAt: sql`clock_timestamp()`,
      })),
    );
  for (const ids of batches(plan.confirmedIds))
    await tx
      .update(observations)
      .set({ lastConfirmedAt: fetchedAt })
      .where(inArray(observations.id, ids));
  for (const ids of batches(plan.withdrawnIds))
    await tx
      .update(observations)
      .set({ withdrawnAt: fetchedAt })
      .where(inArray(observations.id, ids));
  for (const batch of batches(plan.changes))
    await tx.insert(evidenceChanges).values(
      batch.map(({ candidate, previousValue }) => ({
        sourceDocumentId: documentId,
        subjectType: candidate.subjectType,
        subjectKey: candidate.subjectKey,
        field: candidate.metric,
        previousValue,
        nextValue: candidate.value,
        firstSeenAt: fetchedAt,
        lastSeenAt: fetchedAt,
        changeHash: sha256(
          stableStringify({
            subjectType: candidate.subjectType,
            subjectKey: candidate.subjectKey,
            field: candidate.metric,
            previousValue,
            nextValue: candidate.value,
            sourceDocumentId: documentId,
            // A source can return to an earlier document and change again.
            observedAt: fetchedAt.toISOString(),
          }),
        ),
      })),
    );
  return {
    documentsReused: isNew ? 0 : 1,
    entitiesSeen: new Set(candidates.map((item) => item.subjectKey)).size,
    ...plan.stats,
  };
}

export async function recordIngestionJob(
  db: DatabaseSession,
  input: {
    connectorKey: string;
    status: "succeeded" | "failed" | "quarantined";
    startedAt: Date;
    error?: string;
    stats?: unknown;
  },
): Promise<void> {
  await db.insert(ingestionJobs).values({ ...input, finishedAt: new Date() });
}
