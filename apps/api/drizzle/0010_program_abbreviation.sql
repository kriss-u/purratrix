ALTER TABLE "program" ADD COLUMN "abbreviation" text;--> statement-breakpoint
ALTER TABLE "program" ADD CONSTRAINT "program_abbreviation_key" UNIQUE("abbreviation");--> statement-breakpoint
-- Degree levels get a short form too. Only levels that do not have one yet are filled in, so an edit is never overwritten.
UPDATE "registry_entry"
SET "spec" = "spec" || jsonb_build_object('abbreviation', CASE WHEN "key" LIKE 'bachelors%' THEN 'BS' WHEN "key" = 'masters' THEN 'MS' WHEN "key" = 'phd' THEN 'PhD' END)
WHERE "kind" = 'degree_level' AND NOT ("spec" ? 'abbreviation') AND ("key" LIKE 'bachelors%' OR "key" IN ('masters', 'phd'));
