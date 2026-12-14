ALTER TABLE "roadmap" ADD COLUMN "source_recheck" text;--> statement-breakpoint
ALTER TABLE "roadmap" ADD COLUMN "source_recheck_days" integer;--> statement-breakpoint
ALTER TABLE "roadmap" ADD COLUMN "sources_checked_at" timestamp (3);--> statement-breakpoint
ALTER TABLE "roadmap_source" ADD COLUMN "check_error" text;--> statement-breakpoint
ALTER TABLE "roadmap" ADD CONSTRAINT "roadmap_source_recheck_check" CHECK (("roadmap"."source_recheck" is null and "roadmap"."source_recheck_days" is null) or ("roadmap"."source_recheck" in ('every', 'before_deadline') and "roadmap"."source_recheck_days" between 1 and 365));