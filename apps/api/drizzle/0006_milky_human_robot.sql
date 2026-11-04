CREATE TABLE "block" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "block_slug_key" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "block_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"block_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"state" text NOT NULL,
	"rev" integer DEFAULT 0 NOT NULL,
	"doc" jsonb NOT NULL,
	"entry_node_id" text NOT NULL,
	"exit_node_id" text NOT NULL,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "block_version_block_id_number_key" UNIQUE("block_id","number")
);
--> statement-breakpoint
ALTER TABLE "block_version" ADD CONSTRAINT "block_version_block_id_block_id_fk" FOREIGN KEY ("block_id") REFERENCES "public"."block"("id") ON DELETE cascade ON UPDATE cascade;