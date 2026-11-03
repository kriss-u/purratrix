ALTER TABLE "roadmap" ADD COLUMN "degree_level" text;--> statement-breakpoint
-- Deadline rules used to be { season: rule }. They are now { degreeLevel: { season: rule } }. The old rules were written for undergraduate freshmen.
UPDATE "registry_entry"
SET "spec" = jsonb_set("spec", '{rules}', jsonb_build_object('bachelors_freshman', "spec"->'rules'))
WHERE "kind" = 'deadline_type' AND ("spec"->'rules') ?| ARRAY['fall', 'spring', 'summer'];
