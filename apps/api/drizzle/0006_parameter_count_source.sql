ALTER TABLE "models" ADD COLUMN "parameter_count_source" text;--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_parameter_count_source_check" CHECK ("parameter_count_source" IS NULL OR "parameter_count_source" IN ('model-card', 'derived-from-weights-metadata'));
