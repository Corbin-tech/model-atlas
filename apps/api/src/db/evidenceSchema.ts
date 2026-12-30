import { sql } from "drizzle-orm";
import {
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  check,
} from "drizzle-orm/pg-core";

const sourceTypes = [
  "api",
  "open_dataset",
  "primary_page",
  "manual",
  "measurement",
] as const;
const permissionTypes = [
  "api",
  "open_license",
  "public_page",
  "manual",
  "first_party",
] as const;
const entityTypes = [
  "model",
  "provider",
  "endpoint",
  "benchmark",
  "creator",
  "release",
] as const;
const observationStatuses = [
  "machine_extracted",
  "verified",
  "conflict",
  "stale",
  "low_n",
  "missing",
] as const;
const jobStatuses = [
  "queued",
  "running",
  "succeeded",
  "failed",
  "quarantined",
] as const;

export const evidenceSources = pgTable(
  "evidence_sources",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    key: text("key").notNull().unique(),
    issuedRun: integer("issued_run").notNull().default(0),
    appliedRun: integer("applied_run").notNull().default(0),
    name: text("name").notNull(),
    sourceType: text("source_type", { enum: sourceTypes }).notNull(),
    url: text("url").notNull(),
    license: text("license").notNull().default("unreviewed"),
    termsUrl: text("terms_url"),
    permissionBasis: text("permission_basis", {
      enum: permissionTypes,
    }).notNull(),
    trustTier: text("trust_tier").notNull().default("unreviewed"),
    parserVersion: text("parser_version").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check(
      "evidence_source_type_check",
      sql`${table.sourceType} IN ('api','open_dataset','primary_page','manual','measurement')`,
    ),
    check(
      "evidence_permission_check",
      sql`${table.permissionBasis} IN ('api','open_license','public_page','manual','first_party')`,
    ),
  ],
);

export const sourceDocuments = pgTable(
  "source_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => evidenceSources.id, { onDelete: "restrict" }),
    url: text("url").notNull(),
    contentHash: text("content_hash").notNull().unique(),
    httpStatus: integer("http_status"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
    parserVersion: text("parser_version").notNull(),
    rawPayload: jsonb("raw_payload").notNull(),
    metadata: jsonb("metadata"),
  },
  (table) => [
    index("source_documents_source_fetched_idx").on(
      table.sourceId,
      table.fetchedAt,
    ),
    check(
      "source_documents_hash_length",
      sql`length(${table.contentHash}) = 64`,
    ),
  ],
);

export const canonicalEntities = pgTable(
  "canonical_entities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entityType: text("entity_type", { enum: entityTypes }).notNull(),
    canonicalKey: text("canonical_key").notNull(),
    name: text("name").notNull(),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("canonical_entities_type_key_idx").on(
      table.entityType,
      table.canonicalKey,
    ),
    check(
      "canonical_entity_type_check",
      sql`${table.entityType} IN ('model','provider','endpoint','benchmark','creator','release')`,
    ),
  ],
);

export const entityAliases = pgTable(
  "entity_aliases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entityId: uuid("entity_id")
      .notNull()
      .references(() => canonicalEntities.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => evidenceSources.id, { onDelete: "cascade" }),
    alias: text("alias").notNull(),
    confidence: doublePrecision("confidence").notNull().default(0.5),
    reviewState: text("review_state").notNull().default("machine_extracted"),
  },
  (table) => [
    uniqueIndex("entity_aliases_source_alias_idx").on(
      table.sourceId,
      table.alias,
    ),
    check(
      "entity_alias_confidence_range",
      sql`${table.confidence} BETWEEN 0 AND 1`,
    ),
  ],
);

export const observations = pgTable(
  "observations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entityId: uuid("entity_id").references(() => canonicalEntities.id, {
      onDelete: "set null",
    }),
    sourceDocumentId: uuid("source_document_id")
      .notNull()
      .references(() => sourceDocuments.id, { onDelete: "restrict" }),
    subjectType: text("subject_type", { enum: entityTypes }).notNull(),
    subjectKey: text("subject_key").notNull(),
    metric: text("metric").notNull(),
    value: jsonb("value").notNull(),
    unit: text("unit"),
    methodologyKey: text("methodology_key").notNull().default("unscoped"),
    confidence: doublePrecision("confidence").notNull().default(0.5),
    status: text("status", { enum: observationStatuses })
      .notNull()
      .default("machine_extracted"),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    validAt: timestamp("valid_at", { withTimezone: true }),
    parserVersion: text("parser_version").notNull(),
    lastConfirmedAt: timestamp("last_confirmed_at", {
      withTimezone: true,
    }).notNull(),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    metadata: jsonb("metadata"),
  },
  (table) => [
    index("observations_subject_metric_idx").on(
      table.subjectType,
      table.subjectKey,
      table.metric,
    ),
    index("observations_document_idx").on(table.sourceDocumentId),
    check(
      "observation_confidence_range",
      sql`${table.confidence} BETWEEN 0 AND 1`,
    ),
    check(
      "observation_status_check",
      sql`${table.status} IN ('machine_extracted','verified','conflict','stale','low_n','missing')`,
    ),
  ],
);

export const evidenceChanges = pgTable(
  "evidence_changes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceDocumentId: uuid("source_document_id")
      .notNull()
      .references(() => sourceDocuments.id, { onDelete: "restrict" }),
    subjectType: text("subject_type", { enum: entityTypes }).notNull(),
    subjectKey: text("subject_key").notNull(),
    field: text("field").notNull(),
    previousValue: jsonb("previous_value"),
    nextValue: jsonb("next_value").notNull(),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull(),
    changeHash: text("change_hash").notNull().unique(),
  },
  (table) => [
    index("evidence_changes_subject_idx").on(
      table.subjectType,
      table.subjectKey,
      table.field,
    ),
    index("evidence_changes_seen_idx").on(table.firstSeenAt),
    check("evidence_change_hash_length", sql`length(${table.changeHash}) = 64`),
  ],
);

export const ingestionJobs = pgTable(
  "ingestion_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    connectorKey: text("connector_key").notNull(),
    status: text("status", { enum: jobStatuses }).notNull(),
    queuedAt: timestamp("queued_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(1),
    error: text("error"),
    stats: jsonb("stats"),
  },
  (table) => [
    index("ingestion_jobs_connector_idx").on(
      table.connectorKey,
      table.queuedAt,
    ),
    check(
      "ingestion_job_status_check",
      sql`${table.status} IN ('queued','running','succeeded','failed','quarantined')`,
    ),
    check("ingestion_job_attempts_positive", sql`${table.attempts} > 0`),
  ],
);

export type EvidenceSourceRow = typeof evidenceSources.$inferSelect;
export type SourceDocumentRow = typeof sourceDocuments.$inferSelect;
export type ObservationRow = typeof observations.$inferSelect;
export type EvidenceChangeRow = typeof evidenceChanges.$inferSelect;
