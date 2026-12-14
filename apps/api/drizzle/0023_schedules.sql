CREATE TABLE "deadline_rule" (
	"schedule_id" uuid NOT NULL,
	"deadline_type_key" text NOT NULL,
	"period_key" text NOT NULL,
	"month" integer NOT NULL,
	"day" integer NOT NULL,
	"year_offset" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "deadline_rule_pkey" PRIMARY KEY("schedule_id","deadline_type_key","period_key"),
	CONSTRAINT "deadline_rule_month_check" CHECK ("deadline_rule"."month" between 1 and 12),
	CONSTRAINT "deadline_rule_day_check" CHECK ("deadline_rule"."day" between 1 and 31),
	CONSTRAINT "deadline_rule_year_offset_check" CHECK ("deadline_rule"."year_offset" between -2 and 1)
);
--> statement-breakpoint
CREATE TABLE "deadline_type" (
	"key" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	CONSTRAINT "deadline_type_key_check" CHECK ("deadline_type"."key" ~ '^[a-z][a-z0-9_]{0,31}$'),
	CONSTRAINT "deadline_type_name_check" CHECK (length("deadline_type"."name") between 1 and 60),
	CONSTRAINT "deadline_type_state_check" CHECK ("deadline_type"."state" in ('active', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "period" (
	"key" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	CONSTRAINT "period_key_check" CHECK ("period"."key" ~ '^[a-z][a-z0-9_]{0,31}$'),
	CONSTRAINT "period_name_check" CHECK (length("period"."name") between 1 and 60),
	CONSTRAINT "period_state_check" CHECK ("period"."state" in ('active', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "roadmap_deadline" (
	"roadmap_id" uuid NOT NULL,
	"deadline_type_key" text NOT NULL,
	"date" date NOT NULL,
	CONSTRAINT "roadmap_deadline_pkey" PRIMARY KEY("roadmap_id","deadline_type_key")
);
--> statement-breakpoint
CREATE TABLE "schedule" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "schedule_name_check" CHECK (length("schedule"."name") between 1 and 80)
);
--> statement-breakpoint
ALTER TABLE "category" ADD COLUMN "schedule_id" uuid;--> statement-breakpoint
ALTER TABLE "roadmap" ADD COLUMN "schedule_id" uuid;--> statement-breakpoint
ALTER TABLE "roadmap" ADD COLUMN "period_key" text;--> statement-breakpoint
ALTER TABLE "roadmap" ADD COLUMN "term_year" integer;--> statement-breakpoint
ALTER TABLE "deadline_rule" ADD CONSTRAINT "deadline_rule_schedule_id_schedule_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."schedule"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "deadline_rule" ADD CONSTRAINT "deadline_rule_deadline_type_key_deadline_type_key_fk" FOREIGN KEY ("deadline_type_key") REFERENCES "public"."deadline_type"("key") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "deadline_rule" ADD CONSTRAINT "deadline_rule_period_key_period_key_fk" FOREIGN KEY ("period_key") REFERENCES "public"."period"("key") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "roadmap_deadline" ADD CONSTRAINT "roadmap_deadline_roadmap_id_roadmap_id_fk" FOREIGN KEY ("roadmap_id") REFERENCES "public"."roadmap"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "roadmap_deadline" ADD CONSTRAINT "roadmap_deadline_deadline_type_key_deadline_type_key_fk" FOREIGN KEY ("deadline_type_key") REFERENCES "public"."deadline_type"("key") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "schedule_name_key" ON "schedule" USING btree (lower("name"));--> statement-breakpoint
ALTER TABLE "category" ADD CONSTRAINT "category_schedule_id_schedule_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."schedule"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "roadmap" ADD CONSTRAINT "roadmap_schedule_id_schedule_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."schedule"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "roadmap" ADD CONSTRAINT "roadmap_period_key_period_key_fk" FOREIGN KEY ("period_key") REFERENCES "public"."period"("key") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
-- Data: degree levels become schedules, seasons become periods, deadline types and term dates move into tables. Only what an install already
-- uses is created, so a fresh database gets no example data (that is db:seed:example).
INSERT INTO "period" ("key", "name", "position")
SELECT s.key, s.name, s.pos
FROM (VALUES ('fall', 'Fall', 0), ('spring', 'Spring', 1), ('summer', 'Summer', 2)) AS s(key, name, pos)
WHERE EXISTS (SELECT 1 FROM "roadmap" WHERE "term"->>'season' = s.key)
   OR EXISTS (
     SELECT 1
     FROM "registry_entry" r
     CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(r."spec"->'rules') = 'object' THEN r."spec"->'rules' ELSE '{}'::jsonb END) AS lv
     CROSS JOIN LATERAL jsonb_object_keys(CASE WHEN jsonb_typeof(lv.value) = 'object' THEN lv.value ELSE '{}'::jsonb END) AS sk
     WHERE r."kind" = 'deadline_type' AND sk = s.key
   );--> statement-breakpoint
INSERT INTO "deadline_type" ("key", "name", "position", "state")
SELECT r."key", r."spec"->>'name', (row_number() OVER (ORDER BY r."spec"->>'name') - 1)::int, r."state"
FROM "registry_entry" r
WHERE r."kind" = 'deadline_type';--> statement-breakpoint
-- A date kept for a kind of deadline that is no longer in the registry keeps its date, under an archived type named by its key.
INSERT INTO "deadline_type" ("key", "name", "position", "state")
SELECT DISTINCT d.key, d.key, 1000, 'archived'
FROM "roadmap" r CROSS JOIN LATERAL jsonb_each_text(CASE WHEN jsonb_typeof(r."term_dates") = 'object' THEN r."term_dates" ELSE '{}'::jsonb END) AS d
WHERE NOT EXISTS (SELECT 1 FROM "deadline_type" t WHERE t."key" = d.key);--> statement-breakpoint
CREATE TEMP TABLE "_level_schedule" ("level_key" text PRIMARY KEY, "schedule_id" uuid NOT NULL DEFAULT uuidv7(), "name" text NOT NULL);--> statement-breakpoint
INSERT INTO "_level_schedule" ("level_key", "name")
SELECT r."key",
       CASE WHEN count(*) OVER (PARTITION BY lower(r."spec"->>'name')) > 1 THEN (r."spec"->>'name') || ' (' || r."key" || ')' ELSE r."spec"->>'name' END
FROM "registry_entry" r
WHERE r."kind" = 'degree_level';--> statement-breakpoint
INSERT INTO "schedule" ("id", "name") SELECT "schedule_id", "name" FROM "_level_schedule";--> statement-breakpoint
INSERT INTO "deadline_rule" ("schedule_id", "deadline_type_key", "period_key", "month", "day", "year_offset")
SELECT ls."schedule_id", r."key", sk.key, (sk.value->>'month')::int, (sk.value->>'day')::int, coalesce((sk.value->>'yearOffset')::int, 0)
FROM "registry_entry" r
CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(r."spec"->'rules') = 'object' THEN r."spec"->'rules' ELSE '{}'::jsonb END) AS lv
CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(lv.value) = 'object' THEN lv.value ELSE '{}'::jsonb END) AS sk
JOIN "_level_schedule" ls ON ls."level_key" = lv.key
JOIN "period" p ON p."key" = sk.key
WHERE r."kind" = 'deadline_type';--> statement-breakpoint
-- A category whose roadmaps all had one degree level passes that level's schedule down. So does an empty category made from a level (0021 named
-- those after the level), so roadmaps added there later get the same dates.
UPDATE "category" c SET "schedule_id" = ls."schedule_id"
FROM (
  SELECT r."category_id", min(r."degree_level") AS "level_key"
  FROM "roadmap" r
  GROUP BY r."category_id"
  HAVING count(DISTINCT r."degree_level") = 1 AND count(*) = count(r."degree_level")
) AS one
JOIN "_level_schedule" ls ON ls."level_key" = one."level_key"
WHERE c."id" = one."category_id";--> statement-breakpoint
UPDATE "category" c SET "schedule_id" = ls."schedule_id"
FROM "registry_entry" lvl
JOIN "_level_schedule" ls ON ls."level_key" = lvl."key"
WHERE lvl."kind" = 'degree_level' AND c."schedule_id" IS NULL AND c."parent_id" IS NOT NULL AND lower(c."name") = lower(lvl."spec"->>'name')
  AND NOT EXISTS (SELECT 1 FROM "roadmap" r WHERE r."category_id" = c."id");--> statement-breakpoint
-- A roadmap whose level differs from what its category passes down keeps its own.
UPDATE "roadmap" r SET "schedule_id" = ls."schedule_id"
FROM "_level_schedule" ls, "category" c
WHERE ls."level_key" = r."degree_level" AND c."id" = r."category_id" AND c."schedule_id" IS DISTINCT FROM ls."schedule_id";--> statement-breakpoint
UPDATE "roadmap" r SET "period_key" = r."term"->>'season', "term_year" = (r."term"->>'year')::int
WHERE jsonb_typeof(r."term") = 'object' AND jsonb_typeof(r."term"->'year') = 'number'
  AND EXISTS (SELECT 1 FROM "period" p WHERE p."key" = r."term"->>'season');--> statement-breakpoint
INSERT INTO "roadmap_deadline" ("roadmap_id", "deadline_type_key", "date")
SELECT r."id", d.key, d.value::date
FROM "roadmap" r CROSS JOIN LATERAL jsonb_each_text(CASE WHEN jsonb_typeof(r."term_dates") = 'object' THEN r."term_dates" ELSE '{}'::jsonb END) AS d
WHERE d.value ~ '^\d{4}-\d{2}-\d{2}$';--> statement-breakpoint
DELETE FROM "registry_entry" WHERE "kind" IN ('degree_level', 'deadline_type');--> statement-breakpoint
DROP TABLE "_level_schedule";--> statement-breakpoint
ALTER TABLE "roadmap" DROP COLUMN "degree";--> statement-breakpoint
ALTER TABLE "roadmap" DROP COLUMN "degree_level";--> statement-breakpoint
ALTER TABLE "roadmap" DROP COLUMN "term";--> statement-breakpoint
ALTER TABLE "roadmap" DROP COLUMN "term_dates";--> statement-breakpoint
ALTER TABLE "roadmap" ADD CONSTRAINT "roadmap_term_check" CHECK (("roadmap"."period_key" is null) = ("roadmap"."term_year" is null) and ("roadmap"."term_year" is null or "roadmap"."term_year" between 2000 and 2200));