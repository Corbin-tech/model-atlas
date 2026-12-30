CREATE TABLE "evidence_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"observation_id" uuid,
	"benchmark_evidence_id" uuid,
	"decision" text NOT NULL,
	"reviewer" text NOT NULL,
	"note" text,
	"evidence_url" text,
	"reviewed_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "evidence_review_one_target" CHECK (num_nonnulls("evidence_reviews"."observation_id", "evidence_reviews"."benchmark_evidence_id") = 1),
	CONSTRAINT "evidence_review_decision_check" CHECK ("evidence_reviews"."decision" IN ('approved','rejected')),
	CONSTRAINT "evidence_review_approval_has_url" CHECK ("evidence_reviews"."decision" <> 'approved' OR "evidence_reviews"."evidence_url" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "source_fetches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid NOT NULL,
	"source_document_id" uuid NOT NULL,
	"http_status" integer,
	"parser_version" text NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "observations" ADD COLUMN "parser_version" text;--> statement-breakpoint
ALTER TABLE "observations" ADD COLUMN "last_confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "observations" ADD COLUMN "withdrawn_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "evidence_reviews" ADD CONSTRAINT "evidence_reviews_observation_id_observations_id_fk" FOREIGN KEY ("observation_id") REFERENCES "public"."observations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_reviews" ADD CONSTRAINT "evidence_reviews_benchmark_evidence_id_benchmark_evidence_id_fk" FOREIGN KEY ("benchmark_evidence_id") REFERENCES "public"."benchmark_evidence"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_fetches" ADD CONSTRAINT "source_fetches_source_id_evidence_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."evidence_sources"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_fetches" ADD CONSTRAINT "source_fetches_source_document_id_source_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."source_documents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "evidence_reviews_observation_idx" ON "evidence_reviews" USING btree ("observation_id","reviewed_at");--> statement-breakpoint
CREATE INDEX "evidence_reviews_benchmark_idx" ON "evidence_reviews" USING btree ("benchmark_evidence_id","reviewed_at");--> statement-breakpoint
CREATE INDEX "source_fetches_source_fetched_idx" ON "source_fetches" USING btree ("source_id","fetched_at");--> statement-breakpoint
-- Existing rows: the only fetch that is known is the first one for each document.
INSERT INTO "source_fetches" ("source_id", "source_document_id", "http_status", "parser_version", "fetched_at")
SELECT "source_id", "id", "http_status", "parser_version", "fetched_at" FROM "source_documents";--> statement-breakpoint
UPDATE "observations" SET
	"parser_version" = "source_documents"."parser_version",
	"last_confirmed_at" = "observations"."observed_at"
FROM "source_documents" WHERE "source_documents"."id" = "observations"."source_document_id";--> statement-breakpoint
ALTER TABLE "observations" ALTER COLUMN "parser_version" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "observations" ALTER COLUMN "last_confirmed_at" SET NOT NULL;
