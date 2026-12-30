import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import {
  evidenceSources,
  observations,
  sourceDocuments,
} from "./evidenceSchema";
import { benchmarkEvidence } from "./schema";

/** One row for each successful fetch, also when the content did not change. */
export const sourceFetches = pgTable(
  "source_fetches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => evidenceSources.id, { onDelete: "restrict" }),
    sourceDocumentId: uuid("source_document_id")
      .notNull()
      .references(() => sourceDocuments.id, { onDelete: "restrict" }),
    httpStatus: integer("http_status"),
    parserVersion: text("parser_version").notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("source_fetches_source_fetched_idx").on(
      table.sourceId,
      table.fetchedAt,
    ),
  ],
);

/** Append-only human decisions. The latest decision for a target applies. */
export const evidenceReviews = pgTable(
  "evidence_reviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    observationId: uuid("observation_id").references(() => observations.id, {
      onDelete: "restrict",
    }),
    benchmarkEvidenceId: uuid("benchmark_evidence_id").references(
      () => benchmarkEvidence.id,
      { onDelete: "restrict" },
    ),
    decision: text("decision", { enum: ["approved", "rejected"] }).notNull(),
    reviewer: text("reviewer").notNull(),
    note: text("note"),
    evidenceUrl: text("evidence_url"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true })
      .default(sql`clock_timestamp()`)
      .notNull(),
  },
  (table) => [
    index("evidence_reviews_observation_idx").on(
      table.observationId,
      table.reviewedAt,
    ),
    index("evidence_reviews_benchmark_idx").on(
      table.benchmarkEvidenceId,
      table.reviewedAt,
    ),
    check(
      "evidence_review_one_target",
      sql`num_nonnulls(${table.observationId}, ${table.benchmarkEvidenceId}) = 1`,
    ),
    check(
      "evidence_review_decision_check",
      sql`${table.decision} IN ('approved','rejected')`,
    ),
    check(
      "evidence_review_approval_has_url",
      sql`${table.decision} <> 'approved' OR ${table.evidenceUrl} IS NOT NULL`,
    ),
  ],
);
