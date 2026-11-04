-- A step's text is a detail page, not a "why it matters" note, so the field is now `details`.
-- Rename it in every saved roadmap version, every shared block version, and every published (compiled) graph.
UPDATE "roadmap_version" SET "doc" = jsonb_set("doc", '{nodes}', (
	SELECT COALESCE(jsonb_agg(
		CASE WHEN n #> '{content,why}' IS NOT NULL
			THEN jsonb_set(n, '{content}', ((n -> 'content') - 'why') || jsonb_build_object('details', n #> '{content,why}'))
			ELSE n END
		ORDER BY ord), '[]'::jsonb)
	FROM jsonb_array_elements("doc" -> 'nodes') WITH ORDINALITY AS t(n, ord)))
WHERE jsonb_path_exists("doc", '$.nodes[*].content.why');
--> statement-breakpoint
UPDATE "block_version" SET "doc" = jsonb_set("doc", '{nodes}', (
	SELECT COALESCE(jsonb_agg(
		CASE WHEN n #> '{content,why}' IS NOT NULL
			THEN jsonb_set(n, '{content}', ((n -> 'content') - 'why') || jsonb_build_object('details', n #> '{content,why}'))
			ELSE n END
		ORDER BY ord), '[]'::jsonb)
	FROM jsonb_array_elements("doc" -> 'nodes') WITH ORDINALITY AS t(n, ord)))
WHERE jsonb_path_exists("doc", '$.nodes[*].content.why');
--> statement-breakpoint
UPDATE "roadmap_published" SET "graph" = jsonb_set("graph", '{nodes}', (
	SELECT COALESCE(jsonb_agg(
		CASE WHEN n ? 'why' THEN (n - 'why') || jsonb_build_object('details', n -> 'why') ELSE n END
		ORDER BY ord), '[]'::jsonb)
	FROM jsonb_array_elements("graph" -> 'nodes') WITH ORDINALITY AS t(n, ord)))
WHERE jsonb_path_exists("graph", '$.nodes[*].why');
