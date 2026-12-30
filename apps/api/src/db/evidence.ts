import { publicCitation } from "../domain/citations";
import { and, desc, eq, sql } from "drizzle-orm";
import type { BenchmarkEvidenceSummary } from "@model-atlas/shared";
import type { Database } from "./client";
import { latestReviews } from "./evidenceReviews";
import { benchmarkEvidence, evidenceReviews } from "./schema";

export interface EvidenceRecord {
  subjectSlug: string;
  benchmarkName: string;
  benchmarkVersion: string;
  sourceUrl: string;
  sourceHash: string;
  sampleCount: number;
  measuredAt: Date;
  payload: unknown;
}

/** Returns false if the same document already supports the same claim. */
export async function insertEvidence(
  db: Database,
  record: EvidenceRecord,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    // A queue retry or a repeated request must not count as new evidence.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${record.sourceHash}, 0))`,
    );
    const [existing] = await tx
      .select({ id: benchmarkEvidence.id })
      .from(benchmarkEvidence)
      .where(
        and(
          eq(benchmarkEvidence.sourceHash, record.sourceHash),
          eq(benchmarkEvidence.sourceUrl, record.sourceUrl),
          eq(benchmarkEvidence.subjectSlug, record.subjectSlug),
          eq(benchmarkEvidence.benchmarkName, record.benchmarkName),
          eq(benchmarkEvidence.benchmarkVersion, record.benchmarkVersion),
        ),
      )
      .limit(1);
    if (existing) return false;
    await tx.insert(benchmarkEvidence).values(record);
    return true;
  });
}

export async function benchmarkEvidenceFor(
  db: Database,
  modelSlug: string,
): Promise<BenchmarkEvidenceSummary[]> {
  const review = latestReviews(db, evidenceReviews.benchmarkEvidenceId);
  const rows = await db
    .select({ evidence: benchmarkEvidence, decision: review.decision })
    .from(benchmarkEvidence)
    .leftJoin(review, eq(review.targetId, benchmarkEvidence.id))
    .where(eq(benchmarkEvidence.subjectSlug, modelSlug))
    .orderBy(desc(benchmarkEvidence.measuredAt))
    .limit(50);
  return rows.map(({ evidence, decision }) => ({
    id: evidence.id,
    benchmarkName: evidence.benchmarkName,
    benchmarkVersion: evidence.benchmarkVersion,
    sourceUrl: publicCitation(evidence.sourceUrl),
    sourceHash: evidence.sourceHash,
    sampleCount: evidence.sampleCount,
    measuredAt: evidence.measuredAt.toISOString(),
    ingestedAt: evidence.ingestedAt.toISOString(),
    reviewState: decision ?? "unreviewed",
  }));
}
