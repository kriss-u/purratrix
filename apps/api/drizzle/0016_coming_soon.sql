CREATE TABLE "program_coming_soon_level" (
	"program_id" uuid NOT NULL,
	"degree_level" text NOT NULL,
	CONSTRAINT "program_coming_soon_level_program_id_degree_level_pk" PRIMARY KEY("program_id","degree_level")
);
--> statement-breakpoint
ALTER TABLE "program" ADD COLUMN "college" text;--> statement-breakpoint
ALTER TABLE "program" ADD COLUMN "coming_soon" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "program_coming_soon_level" ADD CONSTRAINT "program_coming_soon_level_program_id_program_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."program"("id") ON DELETE cascade ON UPDATE cascade;