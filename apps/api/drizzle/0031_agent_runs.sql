ALTER TABLE "assistant_run" DROP CONSTRAINT "assistant_run_kind_check";--> statement-breakpoint
ALTER TABLE "assistant_run" ADD COLUMN "updated_at" timestamp (3) DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "assistant_run" ADD CONSTRAINT "assistant_run_kind_check" CHECK ("assistant_run"."kind" in ('draft', 'revise', 'recheck', 'agent'));