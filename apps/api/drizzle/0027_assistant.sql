CREATE TABLE "assistant_run" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"roadmap_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"instruction" text,
	"base_rev" integer,
	"proposal_doc" jsonb,
	"proposed_config" jsonb,
	"citations" jsonb,
	"summary" text,
	"tokens_in" integer DEFAULT 0 NOT NULL,
	"tokens_out" integer DEFAULT 0 NOT NULL,
	"error_code" text,
	"created_by" uuid,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	"finished_at" timestamp (3),
	CONSTRAINT "assistant_run_kind_check" CHECK ("assistant_run"."kind" in ('draft', 'revise', 'recheck')),
	CONSTRAINT "assistant_run_status_check" CHECK ("assistant_run"."status" in ('queued', 'running', 'ready', 'applied', 'discarded', 'failed')),
	CONSTRAINT "assistant_run_instruction_check" CHECK (length("assistant_run"."instruction") <= 2000)
);
--> statement-breakpoint
CREATE TABLE "assistant_run_source" (
	"run_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"source_id" uuid NOT NULL,
	CONSTRAINT "assistant_run_source_run_id_number_pk" PRIMARY KEY("run_id","number")
);
--> statement-breakpoint
CREATE TABLE "roadmap_source" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"roadmap_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"url" text,
	"content_type" text NOT NULL,
	"sha256" text NOT NULL,
	"text_pages" jsonb NOT NULL,
	"chars" integer NOT NULL,
	"fetched_at" timestamp (3) DEFAULT now() NOT NULL,
	"created_by" uuid,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "roadmap_source_kind_check" CHECK ("roadmap_source"."kind" in ('file', 'url')),
	CONSTRAINT "roadmap_source_url_check" CHECK (("roadmap_source"."kind" = 'url') = ("roadmap_source"."url" is not null)),
	CONSTRAINT "roadmap_source_name_check" CHECK (length("roadmap_source"."name") between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE "step_source" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"roadmap_id" uuid NOT NULL,
	"node_id" text NOT NULL,
	"source_id" uuid NOT NULL,
	"page" integer,
	"quote" text,
	CONSTRAINT "step_source_quote_check" CHECK (length("step_source"."quote") <= 300)
);
--> statement-breakpoint
ALTER TABLE "assistant_run" ADD CONSTRAINT "assistant_run_roadmap_id_roadmap_id_fk" FOREIGN KEY ("roadmap_id") REFERENCES "public"."roadmap"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "assistant_run" ADD CONSTRAINT "assistant_run_created_by_app_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "assistant_run_source" ADD CONSTRAINT "assistant_run_source_run_id_assistant_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."assistant_run"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "assistant_run_source" ADD CONSTRAINT "assistant_run_source_source_id_roadmap_source_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."roadmap_source"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "roadmap_source" ADD CONSTRAINT "roadmap_source_roadmap_id_roadmap_id_fk" FOREIGN KEY ("roadmap_id") REFERENCES "public"."roadmap"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "roadmap_source" ADD CONSTRAINT "roadmap_source_created_by_app_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "step_source" ADD CONSTRAINT "step_source_roadmap_id_roadmap_id_fk" FOREIGN KEY ("roadmap_id") REFERENCES "public"."roadmap"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "step_source" ADD CONSTRAINT "step_source_source_id_roadmap_source_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."roadmap_source"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "assistant_run_roadmap_id_idx" ON "assistant_run" USING btree ("roadmap_id","created_at");--> statement-breakpoint
CREATE INDEX "roadmap_source_roadmap_id_idx" ON "roadmap_source" USING btree ("roadmap_id");--> statement-breakpoint
CREATE INDEX "step_source_roadmap_node_idx" ON "step_source" USING btree ("roadmap_id","node_id");