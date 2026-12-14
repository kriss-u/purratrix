ALTER TABLE "step_progress" ADD COLUMN "done_on" date;--> statement-breakpoint
ALTER TABLE "user_roadmap" ADD COLUMN "started_on" date;--> statement-breakpoint
-- Steps already marked done get the day they were last marked, so deadlines counted from them work at once.
UPDATE "step_progress" SET "done_on" = ("updated_at" AT TIME ZONE 'UTC')::date WHERE "status" = 'done';
