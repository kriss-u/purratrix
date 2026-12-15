ALTER TABLE "app_user" ADD COLUMN "calendar_token_hash" text;--> statement-breakpoint
ALTER TABLE "app_user" ADD CONSTRAINT "app_user_calendar_token_hash_key" UNIQUE("calendar_token_hash");