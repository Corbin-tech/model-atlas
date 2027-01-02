ALTER TABLE "models" ALTER COLUMN "intelligence_index" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "models" ALTER COLUMN "coding_index" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "models" ALTER COLUMN "safety_index" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "models" ALTER COLUMN "cyber_index" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "models" ALTER COLUMN "decision_index" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "models" ALTER COLUMN "cost_per_task_usd" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "models" ALTER COLUMN "time_per_task_minutes" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "models" ALTER COLUMN "output_tokens_per_task" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "models" ALTER COLUMN "sample_count" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "models" ADD COLUMN "context_window_tokens" integer;--> statement-breakpoint
ALTER TABLE "models" DROP CONSTRAINT "models_intelligence_range";--> statement-breakpoint
ALTER TABLE "models" DROP CONSTRAINT "models_coding_range";--> statement-breakpoint
ALTER TABLE "models" DROP CONSTRAINT "models_safety_range";--> statement-breakpoint
ALTER TABLE "models" DROP CONSTRAINT "models_cyber_range";--> statement-breakpoint
ALTER TABLE "models" DROP CONSTRAINT "models_decision_range";--> statement-breakpoint
ALTER TABLE "models" DROP CONSTRAINT "models_cost_nonnegative";--> statement-breakpoint
ALTER TABLE "models" DROP CONSTRAINT "models_time_nonnegative";--> statement-breakpoint
ALTER TABLE "models" DROP CONSTRAINT "models_output_tokens_positive";--> statement-breakpoint
ALTER TABLE "models" DROP CONSTRAINT "models_sample_count_positive";--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_intelligence_range" CHECK ("intelligence_index" IS NULL OR "intelligence_index" BETWEEN 0 AND 100);--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_coding_range" CHECK ("coding_index" IS NULL OR "coding_index" BETWEEN 0 AND 100);--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_safety_range" CHECK ("safety_index" IS NULL OR "safety_index" BETWEEN 0 AND 100);--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_cyber_range" CHECK ("cyber_index" IS NULL OR "cyber_index" BETWEEN 0 AND 100);--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_decision_range" CHECK ("decision_index" IS NULL OR "decision_index" BETWEEN 0 AND 100);--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_cost_nonnegative" CHECK ("cost_per_task_usd" IS NULL OR "cost_per_task_usd" >= 0);--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_time_nonnegative" CHECK ("time_per_task_minutes" IS NULL OR "time_per_task_minutes" >= 0);--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_output_tokens_positive" CHECK ("output_tokens_per_task" IS NULL OR "output_tokens_per_task" > 0);--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_sample_count_positive" CHECK ("sample_count" IS NULL OR "sample_count" > 0);--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_context_window_positive" CHECK ("context_window_tokens" IS NULL OR "context_window_tokens" > 0);
