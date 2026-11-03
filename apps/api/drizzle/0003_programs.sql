CREATE TABLE "program" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "program_slug_key" UNIQUE("slug"),
	CONSTRAINT "program_name_key" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "roadmap" ADD COLUMN "program_id" uuid;--> statement-breakpoint
ALTER TABLE "roadmap" ADD CONSTRAINT "roadmap_program_id_program_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."program"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
-- Programs used to be typed as text on each roadmap. Each distinct name becomes a program, and the roadmaps point at it.
INSERT INTO "program" ("slug", "name")
SELECT
  CASE WHEN row_number() OVER (PARTITION BY "base" ORDER BY "name") = 1 THEN "base" ELSE "base" || '-' || row_number() OVER (PARTITION BY "base" ORDER BY "name") END,
  "name"
FROM (
  SELECT DISTINCT
    trim("program") AS "name",
    coalesce(nullif(trim(both '-' from lower(regexp_replace(regexp_replace(trim("program"), '[''’]', '', 'g'), '[^a-zA-Z0-9]+', '-', 'g'))), ''), 'program') AS "base"
  FROM "roadmap"
) AS "names";
--> statement-breakpoint
UPDATE "roadmap" SET "program_id" = "program"."id" FROM "program" WHERE "program"."name" = trim("roadmap"."program");
