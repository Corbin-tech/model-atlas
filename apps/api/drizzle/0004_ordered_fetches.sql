ALTER TABLE "evidence_sources" ADD COLUMN "issued_run" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "evidence_sources" ADD COLUMN "applied_run" integer DEFAULT 0 NOT NULL;