CREATE TABLE "bucket_version_link" (
	"version_id" uuid NOT NULL,
	"element_kind" text NOT NULL,
	"element_id" text NOT NULL,
	"bucket_id" uuid NOT NULL,
	CONSTRAINT "bucket_version_link_version_id_element_kind_element_id_pk" PRIMARY KEY("version_id","element_kind","element_id"),
	CONSTRAINT "bucket_version_link_kind_check" CHECK ("bucket_version_link"."element_kind" in ('node', 'edge'))
);
--> statement-breakpoint
CREATE TABLE "roadmap_version_link" (
	"version_id" uuid NOT NULL,
	"element_kind" text NOT NULL,
	"element_id" text NOT NULL,
	"bucket_id" uuid NOT NULL,
	CONSTRAINT "roadmap_version_link_version_id_element_kind_element_id_pk" PRIMARY KEY("version_id","element_kind","element_id"),
	CONSTRAINT "roadmap_version_link_kind_check" CHECK ("roadmap_version_link"."element_kind" in ('node', 'edge'))
);
--> statement-breakpoint
ALTER TABLE "bucket_version_link" ADD CONSTRAINT "bucket_version_link_version_id_bucket_version_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."bucket_version"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bucket_version_link" ADD CONSTRAINT "bucket_version_link_bucket_id_bucket_id_fk" FOREIGN KEY ("bucket_id") REFERENCES "public"."bucket"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roadmap_version_link" ADD CONSTRAINT "roadmap_version_link_version_id_roadmap_version_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."roadmap_version"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roadmap_version_link" ADD CONSTRAINT "roadmap_version_link_bucket_id_bucket_id_fk" FOREIGN KEY ("bucket_id") REFERENCES "public"."bucket"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bucket_version_link_bucket_id_idx" ON "bucket_version_link" USING btree ("bucket_id");--> statement-breakpoint
CREATE INDEX "roadmap_version_link_bucket_id_idx" ON "roadmap_version_link" USING btree ("bucket_id");
--> statement-breakpoint
-- roadmap_version: each linked step or connector whose bucket exists gets a link row; a link to a missing bucket stays in the document as it was.
INSERT INTO "roadmap_version_link" ("version_id", "element_kind", "element_id", "bucket_id")
SELECT DISTINCT ON (x.version_id, x.kind, x.element_id) x.version_id, x.kind, x.element_id, x.bucket_id
FROM (
  SELECT v."id" AS version_id, k.kind, e.value->>'id' AS element_id,
    CASE WHEN e.value->'ref'->>'bucketId' ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      THEN (e.value->'ref'->>'bucketId')::uuid END AS bucket_id
  FROM "roadmap_version" v
  CROSS JOIN (VALUES ('node', 'nodes'), ('edge', 'edges')) AS k(kind, field)
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(v."doc"->k.field) = 'array' THEN v."doc"->k.field ELSE '[]'::jsonb END) AS e(value)
  WHERE jsonb_typeof(e.value->'ref') = 'object' AND jsonb_typeof(e.value->'id') = 'string'
) x
WHERE x.bucket_id IS NOT NULL AND EXISTS (SELECT 1 FROM "bucket" b WHERE b."id" = x.bucket_id)
ORDER BY x.version_id, x.kind, x.element_id;
--> statement-breakpoint
UPDATE "roadmap_version" v SET "doc" = jsonb_set(v."doc", '{nodes}', (
  SELECT jsonb_agg(
    CASE WHEN EXISTS (SELECT 1 FROM "roadmap_version_link" l WHERE l."version_id" = v."id" AND l."element_kind" = 'node' AND l."element_id" = e.value->>'id')
      THEN jsonb_set(e.value, '{ref}', (e.value->'ref') - 'bucketId') ELSE e.value END
    ORDER BY e.ord)
  FROM jsonb_array_elements(v."doc"->'nodes') WITH ORDINALITY AS e(value, ord)))
WHERE EXISTS (SELECT 1 FROM "roadmap_version_link" l WHERE l."version_id" = v."id" AND l."element_kind" = 'node');
--> statement-breakpoint
UPDATE "roadmap_version" v SET "doc" = jsonb_set(v."doc", '{edges}', (
  SELECT jsonb_agg(
    CASE WHEN EXISTS (SELECT 1 FROM "roadmap_version_link" l WHERE l."version_id" = v."id" AND l."element_kind" = 'edge' AND l."element_id" = e.value->>'id')
      THEN jsonb_set(e.value, '{ref}', (e.value->'ref') - 'bucketId') ELSE e.value END
    ORDER BY e.ord)
  FROM jsonb_array_elements(v."doc"->'edges') WITH ORDINALITY AS e(value, ord)))
WHERE EXISTS (SELECT 1 FROM "roadmap_version_link" l WHERE l."version_id" = v."id" AND l."element_kind" = 'edge');
--> statement-breakpoint
-- bucket_version: each linked step or connector whose bucket exists gets a link row; a link to a missing bucket stays in the document as it was.
INSERT INTO "bucket_version_link" ("version_id", "element_kind", "element_id", "bucket_id")
SELECT DISTINCT ON (x.version_id, x.kind, x.element_id) x.version_id, x.kind, x.element_id, x.bucket_id
FROM (
  SELECT v."id" AS version_id, k.kind, e.value->>'id' AS element_id,
    CASE WHEN e.value->'ref'->>'bucketId' ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      THEN (e.value->'ref'->>'bucketId')::uuid END AS bucket_id
  FROM "bucket_version" v
  CROSS JOIN (VALUES ('node', 'nodes'), ('edge', 'edges')) AS k(kind, field)
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(v."doc"->k.field) = 'array' THEN v."doc"->k.field ELSE '[]'::jsonb END) AS e(value)
  WHERE jsonb_typeof(e.value->'ref') = 'object' AND jsonb_typeof(e.value->'id') = 'string'
) x
WHERE x.bucket_id IS NOT NULL AND EXISTS (SELECT 1 FROM "bucket" b WHERE b."id" = x.bucket_id)
ORDER BY x.version_id, x.kind, x.element_id;
--> statement-breakpoint
UPDATE "bucket_version" v SET "doc" = jsonb_set(v."doc", '{nodes}', (
  SELECT jsonb_agg(
    CASE WHEN EXISTS (SELECT 1 FROM "bucket_version_link" l WHERE l."version_id" = v."id" AND l."element_kind" = 'node' AND l."element_id" = e.value->>'id')
      THEN jsonb_set(e.value, '{ref}', (e.value->'ref') - 'bucketId') ELSE e.value END
    ORDER BY e.ord)
  FROM jsonb_array_elements(v."doc"->'nodes') WITH ORDINALITY AS e(value, ord)))
WHERE EXISTS (SELECT 1 FROM "bucket_version_link" l WHERE l."version_id" = v."id" AND l."element_kind" = 'node');
--> statement-breakpoint
UPDATE "bucket_version" v SET "doc" = jsonb_set(v."doc", '{edges}', (
  SELECT jsonb_agg(
    CASE WHEN EXISTS (SELECT 1 FROM "bucket_version_link" l WHERE l."version_id" = v."id" AND l."element_kind" = 'edge' AND l."element_id" = e.value->>'id')
      THEN jsonb_set(e.value, '{ref}', (e.value->'ref') - 'bucketId') ELSE e.value END
    ORDER BY e.ord)
  FROM jsonb_array_elements(v."doc"->'edges') WITH ORDINALITY AS e(value, ord)))
WHERE EXISTS (SELECT 1 FROM "bucket_version_link" l WHERE l."version_id" = v."id" AND l."element_kind" = 'edge');
