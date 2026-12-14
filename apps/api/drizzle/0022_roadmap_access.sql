ALTER TABLE "roadmap" ADD COLUMN "access" text DEFAULT 'public' NOT NULL;--> statement-breakpoint
ALTER TABLE "roadmap" ADD COLUMN "access_condition" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "roadmap" ADD CONSTRAINT "roadmap_access_check" CHECK ("roadmap"."access" in ('public', 'signedIn', 'cohorts'));