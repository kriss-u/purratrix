CREATE TABLE "site_label" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	CONSTRAINT "site_label_value_check" CHECK (char_length("site_label"."value") between 1 and 40)
);
--> statement-breakpoint
-- An install that already has categories was set up for a university, so it keeps the words its home page showed before labels existed.
INSERT INTO "site_label" ("key", "value")
SELECT k, v FROM (VALUES ('browse', 'Browse programs'), ('filterTop', 'College'), ('filterRows', 'Degree')) AS t(k, v)
WHERE EXISTS (SELECT 1 FROM "category");
