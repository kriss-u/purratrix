ALTER TABLE "roadmap" ADD COLUMN "term" jsonb;--> statement-breakpoint
ALTER TABLE "roadmap" ADD COLUMN "term_dates" jsonb DEFAULT '{}'::jsonb NOT NULL;