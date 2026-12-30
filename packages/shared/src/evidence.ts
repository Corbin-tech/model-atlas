import { z } from "zod";

/** Matches the 14-day window that the catalog uses for `staleAfter`. */
export const EVIDENCE_STALE_AFTER_DAYS = 14;

export function isEvidenceStale(
  lastConfirmedAt: Date,
  now = new Date(),
): boolean {
  return (
    now.getTime() - lastConfirmedAt.getTime() >
    EVIDENCE_STALE_AFTER_DAYS * 86_400_000
  );
}

export const reviewStateSchema = z.enum(["unreviewed", "approved", "rejected"]);
export type ReviewState = z.infer<typeof reviewStateSchema>;

export const evidenceSourceStatusSchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  sourceType: z.string().min(1),
  permissionBasis: z.string().min(1),
  license: z.string().min(1),
  trustTier: z.string().min(1),
  parserVersion: z.string().min(1),
  url: z.string().min(1).nullable(),
  /** Latest successful fetch, also when the content did not change. */
  lastFetchedAt: z.iso.datetime().nullable(),
  /** Latest finished run, also when it failed. */
  lastAttemptAt: z.iso.datetime().nullable(),
  /** Latest fetch that added or changed an observation. */
  lastObservationChangeAt: z.iso.datetime().nullable(),
  isStale: z.boolean(),
  latestContentHash: z.string().nullable(),
  documentCount: z.number().int().nonnegative(),
  observationCount: z.number().int().nonnegative(),
  lastJobStatus: z.string().nullable(),
});
export type EvidenceSourceStatus = z.infer<typeof evidenceSourceStatusSchema>;

export const evidenceChangeSchema = z.object({
  id: z.string().min(1),
  subjectType: z.string().min(1),
  subjectKey: z.string().min(1),
  field: z.string().min(1),
  previousValue: z.unknown(),
  nextValue: z.unknown(),
  firstSeenAt: z.iso.datetime(),
  sourceName: z.string().min(1),
});
export type EvidenceChange = z.infer<typeof evidenceChangeSchema>;

export const evidenceObservationSchema = z.object({
  id: z.string().min(1),
  subjectType: z.string().min(1),
  subjectKey: z.string().min(1),
  metric: z.string().min(1),
  value: z.unknown(),
  unit: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  status: z.string().min(1),
  observedAt: z.iso.datetime(),
  /** Latest fetch in which the source still stated this value. */
  lastConfirmedAt: z.iso.datetime(),
  /** Set when the source still lists the subject but no longer states this. */
  withdrawnAt: z.iso.datetime().nullable(),
  /** False when a newer observation replaced this one, or it was withdrawn. */
  isCurrent: z.boolean(),
  isStale: z.boolean(),
  reviewState: reviewStateSchema,
  reviewedAt: z.iso.datetime().nullable(),
  reviewEvidenceUrl: z.string().nullable(),
  /** How the extractor reached the value, for example a repository name. */
  basis: z.string().nullable(),
  sourceKey: z.string().min(1),
  sourceName: z.string().min(1),
  sourceUrl: z.string().min(1).nullable(),
  sourceLicense: z.string().min(1),
  parserVersion: z.string().min(1),
  contentHash: z.string().min(1),
  fetchedAt: z.iso.datetime(),
});
export type EvidenceObservation = z.infer<typeof evidenceObservationSchema>;

export const evidenceOverviewSchema = z.object({
  sources: z.array(evidenceSourceStatusSchema),
  changes: z.array(evidenceChangeSchema),
  observations: z.array(evidenceObservationSchema),
  generatedAt: z.iso.datetime(),
});
export type EvidenceOverview = z.infer<typeof evidenceOverviewSchema>;

export const observationFilterSchema = z.object({
  subjectKey: z.string().trim().min(1).max(200).optional(),
  metric: z.string().trim().min(1).max(120).optional(),
  sourceKey: z.string().trim().min(1).max(120).optional(),
  reviewState: reviewStateSchema.optional(),
  currentOnly: z.boolean().default(true),
  limit: z.number().int().min(1).max(100).default(25),
  offset: z.number().int().min(0).max(10_000).default(0),
});
export type ObservationFilter = z.infer<typeof observationFilterSchema>;

export const observationPageSchema = z.object({
  items: z.array(evidenceObservationSchema),
  total: z.number().int().nonnegative(),
});
export type ObservationPage = z.infer<typeof observationPageSchema>;

export const evidenceFieldSchema = z.enum([
  "license",
  "alignment",
  "parameterCountBillion",
]);
export type EvidenceField = z.infer<typeof evidenceFieldSchema>;

export const fieldEvidenceStateSchema = z.enum([
  /** No usable observation. The catalog value is not backed by evidence. */
  "no_evidence",
  /** An observation exists, but nobody reviewed it. It is not applied. */
  "pending_review",
  /** Approved, but the extraction is too weak to change the catalog. */
  "low_confidence",
  /** Approved, strong enough, and still what the source states. Applied. */
  "approved",
  /** Applied, but the source changed after the review. */
  "changed_since_review",
]);
export type FieldEvidenceState = z.infer<typeof fieldEvidenceStateSchema>;

export const fieldEvidenceSchema = z.object({
  field: evidenceFieldSchema,
  state: fieldEvidenceStateSchema,
  /** True only when the served catalog value comes from this observation. */
  applied: z.boolean(),
  observationId: z.string().nullable(),
  observedValue: z.unknown(),
  confidence: z.number().min(0).max(1).nullable(),
  lastConfirmedAt: z.iso.datetime().nullable(),
  isStale: z.boolean(),
});
export type FieldEvidence = z.infer<typeof fieldEvidenceSchema>;

export const modelEvidenceSchema = z.object({
  modelSlug: z.string().min(1),
  fields: z.array(fieldEvidenceSchema),
});
export type ModelEvidence = z.infer<typeof modelEvidenceSchema>;

const listingFactSchema = z
  .object({
    value: z.number().nonnegative(),
    observationId: z.string().min(1),
    reviewState: reviewStateSchema,
    lastConfirmedAt: z.iso.datetime(),
    isStale: z.boolean(),
  })
  .nullable();

/** One marketplace listing. It is not an offer from a specific provider. */
export const marketplaceListingSchema = z.object({
  sourceKey: z.string().min(1),
  listingId: z.string().min(1),
  scope: z.literal("marketplace_listing"),
  linkBasis: z.literal("source_declared_hugging_face_id"),
  inputPricePerMillionUsd: listingFactSchema,
  outputPricePerMillionUsd: listingFactSchema,
  contextWindowTokens: listingFactSchema,
  unavailable: z.array(z.string().min(1)),
});
export type MarketplaceListing = z.infer<typeof marketplaceListingSchema>;

export const benchmarkEvidenceSummarySchema = z.object({
  id: z.string().min(1),
  benchmarkName: z.string().min(1),
  benchmarkVersion: z.string().min(1),
  sourceUrl: z.string().min(1).nullable(),
  sourceHash: z.string().min(1),
  sampleCount: z.number().int().positive(),
  measuredAt: z.iso.datetime(),
  ingestedAt: z.iso.datetime(),
  reviewState: reviewStateSchema,
});
export type BenchmarkEvidenceSummary = z.infer<
  typeof benchmarkEvidenceSummarySchema
>;

export const citationUrlSchema = z
  .string()
  .max(2048)
  .refine((raw) => {
    if (!URL.canParse(raw)) return false;
    const u = new URL(raw);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      !/[?#%]/.test(raw) &&
      raw === u.href
    );
  }, "use a canonical https URL without credentials, query, fragment or escapes");

export const evidenceReviewInputSchema = z
  .object({
    targetType: z.enum(["observation", "benchmark"]),
    targetId: z.uuid(),
    decision: z.enum(["approved", "rejected"]),
    reviewer: z.string().trim().min(1).max(120),
    note: z.string().trim().max(1_000).optional(),
    evidenceUrl: citationUrlSchema.optional(),
  })
  .refine((review) => review.decision === "rejected" || review.evidenceUrl, {
    path: ["evidenceUrl"],
    error: "an approval needs the https URL that the reviewer checked",
  });
export type EvidenceReviewInput = z.infer<typeof evidenceReviewInputSchema>;
