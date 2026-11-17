CREATE TABLE "user_roadmap" (
	"user_id" uuid NOT NULL,
	"roadmap_id" uuid NOT NULL,
	"hide_inapplicable" boolean DEFAULT false NOT NULL,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "user_roadmap_user_id_roadmap_id_pk" PRIMARY KEY("user_id","roadmap_id")
);
--> statement-breakpoint
ALTER TABLE "user_roadmap" ADD CONSTRAINT "user_roadmap_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "user_roadmap" ADD CONSTRAINT "user_roadmap_roadmap_id_roadmap_id_fk" FOREIGN KEY ("roadmap_id") REFERENCES "public"."roadmap"("id") ON DELETE cascade ON UPDATE cascade;