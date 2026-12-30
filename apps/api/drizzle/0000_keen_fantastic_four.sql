CREATE TABLE "benchmark_evidence" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject_slug" text NOT NULL,
	"benchmark_name" text NOT NULL,
	"benchmark_version" text NOT NULL,
	"source_url" text NOT NULL,
	"source_hash" text NOT NULL,
	"sample_count" integer NOT NULL,
	"measured_at" timestamp with time zone NOT NULL,
	"ingested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"payload" jsonb NOT NULL,
	CONSTRAINT "benchmark_sample_count_positive" CHECK ("benchmark_evidence"."sample_count" > 0)
);
--> statement-breakpoint
CREATE TABLE "model_releases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"release_slug" text NOT NULL,
	"creator" text NOT NULL,
	"released_at" date NOT NULL,
	"intelligence_index" double precision NOT NULL,
	"cost_per_task_usd" double precision NOT NULL,
	CONSTRAINT "model_releases_release_slug_unique" UNIQUE("release_slug"),
	CONSTRAINT "release_intelligence_range" CHECK ("model_releases"."intelligence_index" BETWEEN 0 AND 100),
	CONSTRAINT "release_cost_nonnegative" CHECK ("model_releases"."cost_per_task_usd" >= 0)
);
--> statement-breakpoint
CREATE TABLE "models" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"creator" text NOT NULL,
	"country" text NOT NULL,
	"modality" text NOT NULL,
	"open_weights" boolean NOT NULL,
	"intelligence_index" double precision NOT NULL,
	"coding_index" double precision NOT NULL,
	"safety_index" double precision NOT NULL,
	"cyber_index" double precision NOT NULL,
	"decision_index" double precision NOT NULL,
	"cost_per_task_usd" double precision NOT NULL,
	"time_per_task_minutes" double precision NOT NULL,
	"output_tokens_per_task" integer NOT NULL,
	"sample_count" integer NOT NULL,
	"measured_at" timestamp with time zone NOT NULL,
	"stale_after" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "models_slug_unique" UNIQUE("slug"),
	CONSTRAINT "models_modality_check" CHECK ("models"."modality" IN ('text', 'multimodal')),
	CONSTRAINT "models_intelligence_range" CHECK ("models"."intelligence_index" BETWEEN 0 AND 100),
	CONSTRAINT "models_coding_range" CHECK ("models"."coding_index" BETWEEN 0 AND 100),
	CONSTRAINT "models_safety_range" CHECK ("models"."safety_index" BETWEEN 0 AND 100),
	CONSTRAINT "models_cyber_range" CHECK ("models"."cyber_index" BETWEEN 0 AND 100),
	CONSTRAINT "models_decision_range" CHECK ("models"."decision_index" BETWEEN 0 AND 100),
	CONSTRAINT "models_cost_nonnegative" CHECK ("models"."cost_per_task_usd" >= 0),
	CONSTRAINT "models_time_nonnegative" CHECK ("models"."time_per_task_minutes" >= 0),
	CONSTRAINT "models_output_tokens_positive" CHECK ("models"."output_tokens_per_task" > 0),
	CONSTRAINT "models_sample_count_positive" CHECK ("models"."sample_count" > 0)
);
--> statement-breakpoint
CREATE TABLE "provider_offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" text NOT NULL,
	"model_slug" text NOT NULL,
	"input_price_per_million_usd" double precision NOT NULL,
	"output_price_per_million_usd" double precision NOT NULL,
	"context_window_tokens" integer NOT NULL,
	"throughput_tokens_per_second" double precision NOT NULL,
	"latency_milliseconds" double precision NOT NULL,
	"region_count" integer NOT NULL,
	"measured_at" timestamp with time zone NOT NULL,
	CONSTRAINT "provider_input_price_nonnegative" CHECK ("provider_offers"."input_price_per_million_usd" >= 0),
	CONSTRAINT "provider_output_price_nonnegative" CHECK ("provider_offers"."output_price_per_million_usd" >= 0),
	CONSTRAINT "provider_context_positive" CHECK ("provider_offers"."context_window_tokens" > 0),
	CONSTRAINT "provider_throughput_positive" CHECK ("provider_offers"."throughput_tokens_per_second" > 0),
	CONSTRAINT "provider_latency_positive" CHECK ("provider_offers"."latency_milliseconds" > 0),
	CONSTRAINT "provider_regions_positive" CHECK ("provider_offers"."region_count" > 0)
);
--> statement-breakpoint
CREATE INDEX "benchmark_evidence_subject_idx" ON "benchmark_evidence" USING btree ("subject_slug","benchmark_name","benchmark_version");--> statement-breakpoint
CREATE INDEX "provider_offers_model_slug_idx" ON "provider_offers" USING btree ("model_slug");