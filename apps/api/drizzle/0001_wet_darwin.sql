CREATE TABLE "canonical_entities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_type" text NOT NULL,
	"canonical_key" text NOT NULL,
	"name" text NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canonical_entity_type_check" CHECK ("canonical_entities"."entity_type" IN ('model','provider','endpoint','benchmark','creator','release'))
);
--> statement-breakpoint
CREATE TABLE "entity_aliases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"alias" text NOT NULL,
	"confidence" double precision DEFAULT 0.5 NOT NULL,
	"review_state" text DEFAULT 'machine_extracted' NOT NULL,
	CONSTRAINT "entity_alias_confidence_range" CHECK ("entity_aliases"."confidence" BETWEEN 0 AND 1)
);
--> statement-breakpoint
CREATE TABLE "evidence_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_document_id" uuid NOT NULL,
	"subject_type" text NOT NULL,
	"subject_key" text NOT NULL,
	"field" text NOT NULL,
	"previous_value" jsonb,
	"next_value" jsonb NOT NULL,
	"first_seen_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	"change_hash" text NOT NULL,
	CONSTRAINT "evidence_changes_change_hash_unique" UNIQUE("change_hash"),
	CONSTRAINT "evidence_change_hash_length" CHECK (length("evidence_changes"."change_hash") = 64)
);
--> statement-breakpoint
CREATE TABLE "evidence_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"source_type" text NOT NULL,
	"url" text NOT NULL,
	"license" text DEFAULT 'unreviewed' NOT NULL,
	"terms_url" text,
	"permission_basis" text NOT NULL,
	"trust_tier" text DEFAULT 'unreviewed' NOT NULL,
	"parser_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evidence_sources_key_unique" UNIQUE("key"),
	CONSTRAINT "evidence_source_type_check" CHECK ("evidence_sources"."source_type" IN ('api','open_dataset','primary_page','manual','measurement')),
	CONSTRAINT "evidence_permission_check" CHECK ("evidence_sources"."permission_basis" IN ('api','open_license','public_page','manual','first_party'))
);
--> statement-breakpoint
CREATE TABLE "ingestion_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"connector_key" text NOT NULL,
	"status" text NOT NULL,
	"queued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"attempts" integer DEFAULT 1 NOT NULL,
	"error" text,
	"stats" jsonb,
	CONSTRAINT "ingestion_job_status_check" CHECK ("ingestion_jobs"."status" IN ('queued','running','succeeded','failed','quarantined')),
	CONSTRAINT "ingestion_job_attempts_positive" CHECK ("ingestion_jobs"."attempts" > 0)
);
--> statement-breakpoint
CREATE TABLE "observations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_id" uuid,
	"source_document_id" uuid NOT NULL,
	"subject_type" text NOT NULL,
	"subject_key" text NOT NULL,
	"metric" text NOT NULL,
	"value" jsonb NOT NULL,
	"unit" text,
	"methodology_key" text DEFAULT 'unscoped' NOT NULL,
	"confidence" double precision DEFAULT 0.5 NOT NULL,
	"status" text DEFAULT 'machine_extracted' NOT NULL,
	"observed_at" timestamp with time zone NOT NULL,
	"valid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"metadata" jsonb,
	CONSTRAINT "observation_confidence_range" CHECK ("observations"."confidence" BETWEEN 0 AND 1),
	CONSTRAINT "observation_status_check" CHECK ("observations"."status" IN ('machine_extracted','verified','conflict','stale','low_n','missing'))
);
--> statement-breakpoint
CREATE TABLE "source_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid NOT NULL,
	"url" text NOT NULL,
	"content_hash" text NOT NULL,
	"http_status" integer,
	"fetched_at" timestamp with time zone NOT NULL,
	"parser_version" text NOT NULL,
	"raw_payload" jsonb NOT NULL,
	"metadata" jsonb,
	CONSTRAINT "source_documents_content_hash_unique" UNIQUE("content_hash"),
	CONSTRAINT "source_documents_hash_length" CHECK (length("source_documents"."content_hash") = 64)
);
--> statement-breakpoint
ALTER TABLE "entity_aliases" ADD CONSTRAINT "entity_aliases_entity_id_canonical_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."canonical_entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entity_aliases" ADD CONSTRAINT "entity_aliases_source_id_evidence_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."evidence_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_changes" ADD CONSTRAINT "evidence_changes_source_document_id_source_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."source_documents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "observations" ADD CONSTRAINT "observations_entity_id_canonical_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."canonical_entities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "observations" ADD CONSTRAINT "observations_source_document_id_source_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."source_documents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_documents" ADD CONSTRAINT "source_documents_source_id_evidence_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."evidence_sources"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "canonical_entities_type_key_idx" ON "canonical_entities" USING btree ("entity_type","canonical_key");--> statement-breakpoint
CREATE UNIQUE INDEX "entity_aliases_source_alias_idx" ON "entity_aliases" USING btree ("source_id","alias");--> statement-breakpoint
CREATE INDEX "evidence_changes_subject_idx" ON "evidence_changes" USING btree ("subject_type","subject_key","field");--> statement-breakpoint
CREATE INDEX "evidence_changes_seen_idx" ON "evidence_changes" USING btree ("first_seen_at");--> statement-breakpoint
CREATE INDEX "ingestion_jobs_connector_idx" ON "ingestion_jobs" USING btree ("connector_key","queued_at");--> statement-breakpoint
CREATE INDEX "observations_subject_metric_idx" ON "observations" USING btree ("subject_type","subject_key","metric");--> statement-breakpoint
CREATE INDEX "observations_document_idx" ON "observations" USING btree ("source_document_id");--> statement-breakpoint
CREATE INDEX "source_documents_source_fetched_idx" ON "source_documents" USING btree ("source_id","fetched_at");