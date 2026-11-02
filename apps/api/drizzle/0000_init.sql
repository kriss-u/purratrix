CREATE TABLE IF NOT EXISTS "registry_entry" (
	"kind" text NOT NULL,
	"key" text NOT NULL,
	"spec" jsonb NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	CONSTRAINT "registry_entry_kind_key_pk" PRIMARY KEY("kind","key")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "roadmap" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"program" text NOT NULL,
	"degree" text NOT NULL,
	"context" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"published_version_id" uuid,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "roadmap_slug_key" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "roadmap_published" (
	"roadmap_id" uuid PRIMARY KEY NOT NULL,
	"version_id" uuid NOT NULL,
	"compile_rev" integer NOT NULL,
	"graph" jsonb NOT NULL,
	"compiled_at" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "roadmap_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"roadmap_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"state" text NOT NULL,
	"rev" integer DEFAULT 0 NOT NULL,
	"doc" jsonb NOT NULL,
	"label" text,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "roadmap_version_roadmap_id_number_key" UNIQUE("roadmap_id","number")
);
--> statement-breakpoint
DO $$ BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"roadmap_published"'::regclass AND contype = 'f') THEN
		ALTER TABLE "roadmap_published" ADD CONSTRAINT "roadmap_published_roadmap_id_roadmap_id_fk" FOREIGN KEY ("roadmap_id") REFERENCES "public"."roadmap"("id") ON DELETE cascade ON UPDATE cascade;
	END IF;
END $$;--> statement-breakpoint

DO $$ BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"roadmap_version"'::regclass AND contype = 'f') THEN
		ALTER TABLE "roadmap_version" ADD CONSTRAINT "roadmap_version_roadmap_id_roadmap_id_fk" FOREIGN KEY ("roadmap_id") REFERENCES "public"."roadmap"("id") ON DELETE cascade ON UPDATE cascade;
	END IF;
END $$;--> statement-breakpoint

-- Databases created by the old Prisma setup have no DB-side uuid defaults.
ALTER TABLE "roadmap" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();--> statement-breakpoint
ALTER TABLE "roadmap_version" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
