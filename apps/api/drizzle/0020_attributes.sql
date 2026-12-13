CREATE TABLE "attribute" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"question" text NOT NULL,
	"noun" text NOT NULL,
	"kind" text DEFAULT 'choice' NOT NULL,
	"min" double precision,
	"max" double precision,
	"placeholder" text,
	"source" text DEFAULT 'self' NOT NULL,
	"idp_claim" text,
	"position" integer DEFAULT 0 NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "attribute_key_key" UNIQUE("key"),
	CONSTRAINT "attribute_key_check" CHECK ("attribute"."key" ~ '^[a-z][a-z0-9_]{0,39}$'),
	CONSTRAINT "attribute_kind_check" CHECK ("attribute"."kind" in ('choice', 'number')),
	CONSTRAINT "attribute_source_check" CHECK ("attribute"."source" in ('self', 'admin', 'idp')),
	CONSTRAINT "attribute_idp_claim_check" CHECK (("attribute"."source" = 'idp') = ("attribute"."idp_claim" is not null)),
	CONSTRAINT "attribute_state_check" CHECK ("attribute"."state" in ('active', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "attribute_option" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"attribute_id" uuid NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"statement" text,
	"idp_value" text,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "attribute_option_attribute_id_key_key" UNIQUE("attribute_id","key"),
	CONSTRAINT "attribute_option_id_attribute_id_key" UNIQUE("id","attribute_id"),
	CONSTRAINT "attribute_option_key_check" CHECK ("attribute_option"."key" ~ '^[a-z0-9][a-z0-9_]{0,39}$')
);
--> statement-breakpoint
CREATE TABLE "member_attribute" (
	"user_id" uuid NOT NULL,
	"attribute_id" uuid NOT NULL,
	"option_id" uuid,
	"number_value" double precision,
	"source" text NOT NULL,
	"updated_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "member_attribute_user_id_attribute_id_pk" PRIMARY KEY("user_id","attribute_id"),
	CONSTRAINT "member_attribute_one_value_check" CHECK (("member_attribute"."option_id" is null) <> ("member_attribute"."number_value" is null)),
	CONSTRAINT "member_attribute_source_check" CHECK ("member_attribute"."source" in ('self', 'admin', 'idp'))
);
--> statement-breakpoint
ALTER TABLE "attribute_option" ADD CONSTRAINT "attribute_option_attribute_id_attribute_id_fk" FOREIGN KEY ("attribute_id") REFERENCES "public"."attribute"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "member_attribute" ADD CONSTRAINT "member_attribute_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "member_attribute" ADD CONSTRAINT "member_attribute_attribute_id_attribute_id_fk" FOREIGN KEY ("attribute_id") REFERENCES "public"."attribute"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "member_attribute" ADD CONSTRAINT "member_attribute_option_fk" FOREIGN KEY ("option_id","attribute_id") REFERENCES "public"."attribute_option"("id","attribute_id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
-- The questions that used to be built in become ordinary attributes, with the same keys, so every step condition and answer keeps its meaning.
-- Each is created only where something uses it (an answer, a condition, or an old-style "who this is for" note that reads as residency), so a fresh
-- install starts with none.
INSERT INTO "attribute" ("key", "name", "question", "noun", "kind", "source", "position")
SELECT 'residency', 'Residency', 'Are you a domestic or an international student?', 'students', 'choice', 'self', 0
WHERE EXISTS (SELECT 1 FROM "app_user" WHERE "answers" ? 'residency')
   OR EXISTS (SELECT 1 FROM "roadmap_version" WHERE jsonb_path_exists("doc", '$.nodes[*].content ? (exists(@.condition[*] ? (@.facet == "residency")) || exists(@.appliesTo) || exists(@.requirement))'))
   OR EXISTS (SELECT 1 FROM "bucket_version" WHERE jsonb_path_exists("doc", '$.nodes[*].content ? (exists(@.condition[*] ? (@.facet == "residency")) || exists(@.appliesTo) || exists(@.requirement))'));
--> statement-breakpoint
INSERT INTO "attribute_option" ("attribute_id", "key", "label", "statement", "position")
SELECT a."id", v."key", v."label", v."statement", v."position"
FROM "attribute" a, (VALUES ('domestic', 'Domestic', 'I am a domestic student', 0), ('international', 'International', 'I am an international student', 1)) AS v("key", "label", "statement", "position")
WHERE a."key" = 'residency';
--> statement-breakpoint
INSERT INTO "attribute" ("key", "name", "question", "noun", "kind", "min", "max", "placeholder", "source", "position")
SELECT 'gpa_highschool', 'High school GPA', 'What is your weighted high school GPA?', 'High school GPA', 'number', 0, 6, 'e.g. 3.4', 'self', 1
WHERE EXISTS (SELECT 1 FROM "app_user" WHERE "answers" ? 'gpa_highschool')
   OR EXISTS (SELECT 1 FROM "roadmap_version" WHERE jsonb_path_exists("doc", '$.nodes[*].content ? (exists(@.condition[*] ? (@.facet == "gpa_highschool")))'))
   OR EXISTS (SELECT 1 FROM "bucket_version" WHERE jsonb_path_exists("doc", '$.nodes[*].content ? (exists(@.condition[*] ? (@.facet == "gpa_highschool")))'));
--> statement-breakpoint
INSERT INTO "attribute" ("key", "name", "question", "noun", "kind", "min", "max", "placeholder", "source", "position")
SELECT 'gpa_undergrad', 'Undergraduate GPA', 'What is your undergraduate GPA?', 'Undergraduate GPA', 'number', 0, 6, 'e.g. 3.4', 'self', 2
WHERE EXISTS (SELECT 1 FROM "app_user" WHERE "answers" ? 'gpa_undergrad')
   OR EXISTS (SELECT 1 FROM "roadmap_version" WHERE jsonb_path_exists("doc", '$.nodes[*].content ? (exists(@.condition[*] ? (@.facet == "gpa_undergrad")))'))
   OR EXISTS (SELECT 1 FROM "bucket_version" WHERE jsonb_path_exists("doc", '$.nodes[*].content ? (exists(@.condition[*] ? (@.facet == "gpa_undergrad")))'));
--> statement-breakpoint
-- People's answers move into rows. Only values the old code would have accepted are kept: a known option, or a number in range.
INSERT INTO "member_attribute" ("user_id", "attribute_id", "option_id", "source")
SELECT u."id", a."id", o."id", 'self'
FROM "app_user" u
JOIN "attribute" a ON a."kind" = 'choice'
JOIN "attribute_option" o ON o."attribute_id" = a."id" AND o."key" = u."answers" ->> a."key";
--> statement-breakpoint
INSERT INTO "member_attribute" ("user_id", "attribute_id", "number_value", "source")
SELECT u."id", a."id", (u."answers" ->> a."key")::double precision, 'self'
FROM "app_user" u
JOIN "attribute" a ON a."kind" = 'number'
WHERE trim(u."answers" ->> a."key") ~ '^-?[0-9]+(\.[0-9]+)?$'
  AND (u."answers" ->> a."key")::double precision BETWEEN coalesce(a."min", '-Infinity') AND coalesce(a."max", 'Infinity');
--> statement-breakpoint
ALTER TABLE "app_user" DROP COLUMN "answers";