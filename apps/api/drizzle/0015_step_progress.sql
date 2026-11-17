CREATE TABLE "step_progress" (
	"user_id" uuid NOT NULL,
	"roadmap_id" uuid NOT NULL,
	"node_id" text NOT NULL,
	"status" text NOT NULL,
	"updated_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "step_progress_user_id_roadmap_id_node_id_pk" PRIMARY KEY("user_id","roadmap_id","node_id"),
	CONSTRAINT "step_progress_status_check" CHECK ("step_progress"."status" in ('in_progress', 'done', 'skipped'))
);
--> statement-breakpoint
ALTER TABLE "step_progress" ADD CONSTRAINT "step_progress_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "step_progress" ADD CONSTRAINT "step_progress_roadmap_id_roadmap_id_fk" FOREIGN KEY ("roadmap_id") REFERENCES "public"."roadmap"("id") ON DELETE cascade ON UPDATE cascade;