import { publicCitation } from "../domain/citations";
import { desc, eq, isNotNull } from "drizzle-orm";
import type { EvidenceReviewInput } from "@model-atlas/shared";
import type { Database } from "./client";
import { benchmarkEvidence, evidenceReviews, observations } from "./schema";

/** The decision that applies now for each reviewed target. */
export function latestReviews(
  db: Database,
  target:
    | typeof evidenceReviews.observationId
    | typeof evidenceReviews.benchmarkEvidenceId,
) {
  return db
    .selectDistinctOn([target], {
      targetId: target,
      decision: evidenceReviews.decision,
      reviewedAt: evidenceReviews.reviewedAt,
      evidenceUrl: evidenceReviews.evidenceUrl,
    })
    .from(evidenceReviews)
    .where(isNotNull(target))
    .orderBy(target, desc(evidenceReviews.reviewedAt), desc(evidenceReviews.id))
    .as("latest_review");
}

/** Appends a decision. Returns null if the target does not exist. */
export async function recordReview(
  db: Database,
  review: EvidenceReviewInput,
): Promise<string | null> {
  if (review.evidenceUrl !== undefined && !publicCitation(review.evidenceUrl))
    throw new Error("unapproved citation");
  const isObservation = review.targetType === "observation";
  const table = isObservation ? observations : benchmarkEvidence;
  const [target] = await db
    .select({ id: table.id })
    .from(table)
    .where(eq(table.id, review.targetId));
  if (!target) return null;
  const [row] = await db
    .insert(evidenceReviews)
    .values({
      observationId: isObservation ? target.id : null,
      benchmarkEvidenceId: isObservation ? null : target.id,
      decision: review.decision,
      reviewer: review.reviewer,
      note: review.note,
      evidenceUrl: review.evidenceUrl,
    })
    .returning({ id: evidenceReviews.id });
  return row?.id ?? null;
}
