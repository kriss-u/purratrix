-- Programs, their colleges and their degree levels become one category tree: a college is a top-level category, each program sits under its college
-- (or at the top if it has none) and keeps its id, and each degree level a program uses becomes a category under that program, which is where its
-- roadmaps now live. The home page shows the same cards as before: a level is announced as coming soon only where the program was.
CREATE TABLE "category" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"parent_id" uuid,
	"name" text NOT NULL,
	"abbreviation" text,
	"position" integer DEFAULT 0 NOT NULL,
	"coming_soon" boolean DEFAULT false NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "category_name_check" CHECK (length("category"."name") between 1 and 80),
	CONSTRAINT "category_abbreviation_check" CHECK (length("category"."abbreviation") between 1 and 12),
	CONSTRAINT "category_state_check" CHECK ("category"."state" in ('active', 'archived')),
	CONSTRAINT "category_parent_check" CHECK ("category"."parent_id" is distinct from "category"."id")
);
--> statement-breakpoint
ALTER TABLE "category" ADD CONSTRAINT "category_parent_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."category"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "category_sibling_name_key" ON "category" USING btree (coalesce("parent_id", '00000000-0000-0000-0000-000000000000'::uuid),lower("name"));--> statement-breakpoint
ALTER TABLE "roadmap" ADD COLUMN "category_id" uuid;--> statement-breakpoint
-- Colleges, spelled as most of their programs spell them.
INSERT INTO "category" ("name", "position")
SELECT "name", (row_number() OVER (ORDER BY lower("name")) - 1)::int
FROM (SELECT mode() WITHIN GROUP (ORDER BY "college") AS "name" FROM "program" WHERE "college" IS NOT NULL AND trim("college") <> '' GROUP BY lower(trim("college"))) c;
--> statement-breakpoint
-- Programs keep their ids. A program at the top of the tree whose name a college already has gets " program" added, since sibling names are unique.
INSERT INTO "category" ("id", "parent_id", "name", "abbreviation", "position", "coming_soon", "state", "created_at")
SELECT p."id", c."id",
       CASE WHEN c."id" IS NULL AND EXISTS (SELECT 1 FROM "category" x WHERE x."parent_id" IS NULL AND lower(x."name") = lower(p."name")) THEN left(p."name", 72) || ' program' ELSE p."name" END,
       nullif(p."abbreviation", ''),
       (row_number() OVER (PARTITION BY c."id" ORDER BY lower(p."name")) - 1)::int,
       p."coming_soon", p."state", p."created_at"
FROM "program" p
LEFT JOIN "category" c ON c."parent_id" IS NULL AND lower(c."name") = lower(trim(p."college"));
--> statement-breakpoint
-- A level under a program for each level its roadmaps use, and for each level announced as coming soon where the home page showed it (the program was
-- announced, or already had a published roadmap).
INSERT INTO "category" ("parent_id", "name", "abbreviation", "position", "coming_soon", "state")
SELECT u."program_id", l."spec" ->> 'name', nullif(left(l."spec" ->> 'abbreviation', 12), ''),
       (row_number() OVER (PARTITION BY u."program_id" ORDER BY lower(l."spec" ->> 'name')) - 1)::int,
       bool_or(u."soon"), l."state"
FROM (
  SELECT "program_id", "degree_level", false AS "soon" FROM "roadmap" WHERE "degree_level" IS NOT NULL
  UNION ALL
  SELECT s."program_id", s."degree_level", true FROM "program_coming_soon_level" s JOIN "program" p ON p."id" = s."program_id"
  WHERE p."coming_soon" OR EXISTS (SELECT 1 FROM "roadmap" r JOIN "roadmap_published" rp ON rp."roadmap_id" = r."id" WHERE r."program_id" = p."id")
) u
JOIN "registry_entry" l ON l."kind" = 'degree_level' AND l."key" = u."degree_level"
GROUP BY u."program_id", u."degree_level", l."spec", l."state";
--> statement-breakpoint
UPDATE "roadmap" r SET "category_id" = coalesce(
  (SELECT c."id" FROM "category" c JOIN "registry_entry" l ON l."kind" = 'degree_level' AND l."key" = r."degree_level" WHERE c."parent_id" = r."program_id" AND c."name" = l."spec" ->> 'name'),
  r."program_id");
--> statement-breakpoint
ALTER TABLE "roadmap" ALTER COLUMN "category_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "roadmap" ADD CONSTRAINT "roadmap_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "roadmap" DROP CONSTRAINT "roadmap_program_id_program_id_fk";--> statement-breakpoint
ALTER TABLE "roadmap" DROP COLUMN "program_id";--> statement-breakpoint
DROP TABLE "program_coming_soon_level";--> statement-breakpoint
DROP TABLE "program";--> statement-breakpoint
-- The tree is at most four deep and has no loops. The API checks first for a clear message; this is the backstop. An advisory lock serialises
-- changes to the tree, so two moves at once cannot make a loop between them.
CREATE FUNCTION "category_check_tree"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  depth int;
  height int;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('category_tree'));
  IF NEW."parent_id" IS NULL THEN
    depth := 1;
  ELSE
    IF EXISTS (
      WITH RECURSIVE up("id", "parent_id", "n") AS (
        SELECT "id", "parent_id", 1 FROM "category" WHERE "id" = NEW."parent_id"
        UNION ALL
        SELECT c."id", c."parent_id", up."n" + 1 FROM "category" c JOIN up ON c."id" = up."parent_id" WHERE up."n" < 10
      ) SELECT 1 FROM up WHERE "id" = NEW."id"
    ) THEN
      RAISE EXCEPTION 'A category cannot go inside itself' USING ERRCODE = 'check_violation', CONSTRAINT = 'category_tree_check';
    END IF;
    WITH RECURSIVE up("id", "parent_id", "n") AS (
      SELECT "id", "parent_id", 1 FROM "category" WHERE "id" = NEW."parent_id"
      UNION ALL
      SELECT c."id", c."parent_id", up."n" + 1 FROM "category" c JOIN up ON c."id" = up."parent_id" WHERE up."n" < 10
    ) SELECT max("n") + 1 INTO depth FROM up;
  END IF;
  WITH RECURSIVE down("id", "n") AS (
    SELECT NEW."id", 0
    UNION ALL
    SELECT c."id", down."n" + 1 FROM "category" c JOIN down ON c."parent_id" = down."id" WHERE down."n" < 10 AND c."id" <> NEW."id"
  ) SELECT max("n") INTO height FROM down;
  IF depth + height > 4 THEN
    RAISE EXCEPTION 'Categories go at most 4 levels deep' USING ERRCODE = 'check_violation', CONSTRAINT = 'category_tree_check';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER "category_check_tree" BEFORE INSERT OR UPDATE OF "parent_id" ON "category" FOR EACH ROW EXECUTE FUNCTION "category_check_tree"();
