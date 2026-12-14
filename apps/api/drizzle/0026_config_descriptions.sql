ALTER TABLE "category" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "deadline_type" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "period" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "schedule" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "category" ADD CONSTRAINT "category_description_check" CHECK (length("category"."description") <= 500);--> statement-breakpoint
ALTER TABLE "deadline_type" ADD CONSTRAINT "deadline_type_description_check" CHECK (length("deadline_type"."description") <= 500);--> statement-breakpoint
ALTER TABLE "period" ADD CONSTRAINT "period_description_check" CHECK (length("period"."description") <= 500);--> statement-breakpoint
ALTER TABLE "schedule" ADD CONSTRAINT "schedule_description_check" CHECK (length("schedule"."description") <= 500);