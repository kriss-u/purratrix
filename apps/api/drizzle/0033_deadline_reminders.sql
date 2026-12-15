CREATE TABLE "reminder_digest" (
	"user_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"sent_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "reminder_digest_user_id_local_date_pk" PRIMARY KEY("user_id","local_date")
);
--> statement-breakpoint
CREATE TABLE "reminder_link" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"roadmap_id" uuid,
	"created_at" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reminder_sent" (
	"user_id" uuid NOT NULL,
	"roadmap_id" uuid NOT NULL,
	"node_id" text NOT NULL,
	"due_date" date NOT NULL,
	"lead_days" integer NOT NULL,
	"sent_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "reminder_sent_user_id_roadmap_id_node_id_due_date_lead_days_pk" PRIMARY KEY("user_id","roadmap_id","node_id","due_date","lead_days")
);
--> statement-breakpoint
ALTER TABLE "app_user" ADD COLUMN "reminder_days" integer[] DEFAULT '{14,3,1}'::integer[] NOT NULL;--> statement-breakpoint
ALTER TABLE "user_roadmap" ADD COLUMN "remind" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "reminder_digest" ADD CONSTRAINT "reminder_digest_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "reminder_link" ADD CONSTRAINT "reminder_link_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "reminder_link" ADD CONSTRAINT "reminder_link_roadmap_id_roadmap_id_fk" FOREIGN KEY ("roadmap_id") REFERENCES "public"."roadmap"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "reminder_sent" ADD CONSTRAINT "reminder_sent_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "reminder_sent" ADD CONSTRAINT "reminder_sent_roadmap_id_roadmap_id_fk" FOREIGN KEY ("roadmap_id") REFERENCES "public"."roadmap"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "reminder_link_created_at_idx" ON "reminder_link" USING btree ("created_at");