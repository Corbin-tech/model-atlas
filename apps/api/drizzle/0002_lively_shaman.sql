ALTER TABLE "models" ADD COLUMN "hugging_face_id" text;--> statement-breakpoint
ALTER TABLE "models" ADD COLUMN "license" text;--> statement-breakpoint
ALTER TABLE "models" ADD COLUMN "alignment" text;--> statement-breakpoint
ALTER TABLE "models" ADD COLUMN "parameter_count_billion" double precision;--> statement-breakpoint
ALTER TABLE "models" ADD COLUMN "hardware_requirements" jsonb;--> statement-breakpoint
ALTER TABLE "models" ADD COLUMN "niche_fits" jsonb;--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_alignment_check" CHECK ("models"."alignment" IN ('base', 'aligned', 'abliterated', 'uncensored', 'unknown'));