-- Run this single read-only SELECT in the Supabase SQL Editor as project owner.
-- Baseline for harden_security_prelaunch.sql. No user rows or credentials are read.
-- PUBLIC BY DESIGN flags current published content. Revisit before a private beta.
-- Compare metadata only. This cannot verify policy/function bodies or actual access.
WITH expected(name, published) AS (
    VALUES ('profiles', false), ('league_standings', false), ('friend_requests', false),
           ('user_blocks', false), ('community_routes', true), ('route_efforts', true),
           ('community_exercises', true)
), tables AS (
    SELECT name, published, t.rowsecurity AS rls,
           has_any_column_privilege('anon', c.oid, 'SELECT') AS signed_out_read_grant,
           EXISTS (SELECT 1 FROM pg_publication_tables p WHERE p.pubname = 'supabase_realtime'
                   AND p.schemaname = 'public' AND p.tablename = e.name) AS realtime
    FROM expected e
    LEFT JOIN pg_tables t ON t.schemaname = 'public' AND t.tablename = e.name
    LEFT JOIN pg_class c ON c.relnamespace = 'public'::regnamespace AND c.relname = e.name
), functions(signature) AS (
    VALUES ('public.search_masked_profiles(text,text,text,text,integer,integer)'),
           ('public.get_masked_profiles(text,integer,integer)'),
           ('public.get_masked_league_standings(text,text,integer,integer)'),
           ('public.delete_my_cloud_account(text)')
), grants AS (
    SELECT signature,
           has_function_privilege('anon', to_regprocedure(signature), 'EXECUTE') AS signed_out,
           has_function_privilege('authenticated', to_regprocedure(signature), 'EXECUTE') AS signed_in
    FROM functions
)
SELECT name AS object_name,
       CASE WHEN rls IS NOT TRUE OR signed_out_read_grant IS DISTINCT FROM published
                      OR realtime <> (name = 'friend_requests') THEN 'REVIEW'
            WHEN published THEN 'PUBLIC BY DESIGN' ELSE 'MATCH' END AS status,
       json_build_object('rls',rls,'anon_select_grant',signed_out_read_grant,'realtime',realtime) AS details
FROM tables
UNION ALL
SELECT signature, CASE WHEN signed_in AND NOT signed_out THEN 'MATCH' ELSE 'REVIEW' END,
       json_build_object('anon_execute',signed_out,'authenticated_execute',signed_in)
FROM grants
ORDER BY object_name;
