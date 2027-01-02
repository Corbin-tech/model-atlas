import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const models = pgTable(
  "models",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    creator: text("creator").notNull(),
    country: text("country").notNull(),
    modality: text("modality", { enum: ["text", "multimodal"] }).notNull(),
    openWeights: boolean("open_weights").notNull(),
    huggingFaceId: text("hugging_face_id"),
    license: text("license"),
    alignment: text("alignment", {
      enum: ["base", "aligned", "abliterated", "uncensored", "unknown"],
    }),
    parameterCountBillion: doublePrecision("parameter_count_billion"),
    parameterCountSource: text("parameter_count_source"),
    contextWindowTokens: integer("context_window_tokens"),
    hardwareRequirements: jsonb("hardware_requirements"),
    nicheFits: jsonb("niche_fits"),
    intelligenceIndex: doublePrecision("intelligence_index"),
    codingIndex: doublePrecision("coding_index"),
    safetyIndex: doublePrecision("safety_index"),
    cyberIndex: doublePrecision("cyber_index"),
    decisionIndex: doublePrecision("decision_index"),
    costPerTaskUsd: doublePrecision("cost_per_task_usd"),
    timePerTaskMinutes: doublePrecision("time_per_task_minutes"),
    outputTokensPerTask: integer("output_tokens_per_task"),
    sampleCount: integer("sample_count"),
    measuredAt: timestamp("measured_at", { withTimezone: true }).notNull(),
    staleAfter: timestamp("stale_after", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check(
      "models_modality_check",
      sql`${table.modality} IN ('text', 'multimodal')`,
    ),
    check(
      "models_alignment_check",
      sql`${table.alignment} IN ('base', 'aligned', 'abliterated', 'uncensored', 'unknown')`,
    ),
    check(
      "models_intelligence_range",
      sql`${table.intelligenceIndex} IS NULL OR ${table.intelligenceIndex} BETWEEN 0 AND 100`,
    ),
    check(
      "models_coding_range",
      sql`${table.codingIndex} IS NULL OR ${table.codingIndex} BETWEEN 0 AND 100`,
    ),
    check(
      "models_safety_range",
      sql`${table.safetyIndex} IS NULL OR ${table.safetyIndex} BETWEEN 0 AND 100`,
    ),
    check(
      "models_cyber_range",
      sql`${table.cyberIndex} IS NULL OR ${table.cyberIndex} BETWEEN 0 AND 100`,
    ),
    check(
      "models_decision_range",
      sql`${table.decisionIndex} IS NULL OR ${table.decisionIndex} BETWEEN 0 AND 100`,
    ),
    check(
      "models_cost_nonnegative",
      sql`${table.costPerTaskUsd} IS NULL OR ${table.costPerTaskUsd} >= 0`,
    ),
    check(
      "models_time_nonnegative",
      sql`${table.timePerTaskMinutes} IS NULL OR ${table.timePerTaskMinutes} >= 0`,
    ),
    check(
      "models_output_tokens_positive",
      sql`${table.outputTokensPerTask} IS NULL OR ${table.outputTokensPerTask} > 0`,
    ),
    check(
      "models_sample_count_positive",
      sql`${table.sampleCount} IS NULL OR ${table.sampleCount} > 0`,
    ),
    check(
      "models_context_window_positive",
      sql`${table.contextWindowTokens} IS NULL OR ${table.contextWindowTokens} > 0`,
    ),
  ],
);

export const providerOffers = pgTable(
  "provider_offers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: text("provider").notNull(),
    modelSlug: text("model_slug").notNull(),
    inputPricePerMillionUsd: doublePrecision(
      "input_price_per_million_usd",
    ).notNull(),
    outputPricePerMillionUsd: doublePrecision(
      "output_price_per_million_usd",
    ).notNull(),
    contextWindowTokens: integer("context_window_tokens").notNull(),
    throughputTokensPerSecond: doublePrecision(
      "throughput_tokens_per_second",
    ).notNull(),
    latencyMilliseconds: doublePrecision("latency_milliseconds").notNull(),
    regionCount: integer("region_count").notNull(),
    measuredAt: timestamp("measured_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("provider_offers_model_slug_idx").on(table.modelSlug),
    check(
      "provider_input_price_nonnegative",
      sql`${table.inputPricePerMillionUsd} >= 0`,
    ),
    check(
      "provider_output_price_nonnegative",
      sql`${table.outputPricePerMillionUsd} >= 0`,
    ),
    check("provider_context_positive", sql`${table.contextWindowTokens} > 0`),
    check(
      "provider_throughput_positive",
      sql`${table.throughputTokensPerSecond} > 0`,
    ),
    check("provider_latency_positive", sql`${table.latencyMilliseconds} > 0`),
    check("provider_regions_positive", sql`${table.regionCount} > 0`),
  ],
);

export const modelReleases = pgTable(
  "model_releases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    releaseSlug: text("release_slug").notNull().unique(),
    creator: text("creator").notNull(),
    releasedAt: date("released_at").notNull(),
    intelligenceIndex: doublePrecision("intelligence_index").notNull(),
    costPerTaskUsd: doublePrecision("cost_per_task_usd").notNull(),
  },
  (table) => [
    check(
      "release_intelligence_range",
      sql`${table.intelligenceIndex} BETWEEN 0 AND 100`,
    ),
    check("release_cost_nonnegative", sql`${table.costPerTaskUsd} >= 0`),
  ],
);

export const benchmarkEvidence = pgTable(
  "benchmark_evidence",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    subjectSlug: text("subject_slug").notNull(),
    benchmarkName: text("benchmark_name").notNull(),
    benchmarkVersion: text("benchmark_version").notNull(),
    sourceUrl: text("source_url").notNull(),
    sourceHash: text("source_hash").notNull(),
    sampleCount: integer("sample_count").notNull(),
    measuredAt: timestamp("measured_at", { withTimezone: true }).notNull(),
    ingestedAt: timestamp("ingested_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    payload: jsonb("payload").notNull(),
  },
  (table) => [
    index("benchmark_evidence_subject_idx").on(
      table.subjectSlug,
      table.benchmarkName,
      table.benchmarkVersion,
    ),
    check("benchmark_sample_count_positive", sql`${table.sampleCount} > 0`),
  ],
);

export type ModelRow = typeof models.$inferSelect;
export type ProviderOfferRow = typeof providerOffers.$inferSelect;

export * from "./evidenceSchema";
export * from "./evidenceTrackingSchema";
