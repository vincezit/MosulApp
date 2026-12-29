-- Run this single read-only SELECT in the Supabase SQL Editor as project owner.
-- Baseline for harden_security_prelaunch.sql. No user rows or credentials are read.
-- Expect 13 MATCH rows after installing the approval migration.
-- Compare metadata only. This cannot verify policy/function bodies or actual access.
WITH expected(name) AS (
    VALUES ('profiles'), ('league_standings'), ('friend_requests'),
           ('user_blocks'), ('community_routes'), ('route_efforts'),
           ('community_exercises'), ('community_memberships')
), tables AS (
    SELECT name,
           CASE WHEN name = 'community_memberships' THEN
               NOT has_any_column_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE')
           ELSE EXISTS (SELECT 1 FROM pg_policies pol WHERE pol.schemaname='public' AND pol.tablename=e.name
               AND pol.policyname='Approved session required' AND pol.permissive='RESTRICTIVE' AND pol.cmd='ALL')
           END AS gated, t.rowsecurity AS rls,
           has_any_column_privilege('anon', c.oid, 'SELECT') AS signed_out_read_grant,
           EXISTS (SELECT 1 FROM pg_publication_tables p WHERE p.pubname = 'supabase_realtime'
                   AND p.schemaname = 'public' AND p.tablename = e.name) AS realtime
    FROM expected e
    LEFT JOIN pg_tables t ON t.schemaname = 'public' AND t.tablename = e.name
    LEFT JOIN pg_class c ON c.relnamespace = 'public'::regnamespace AND c.relname = e.name
), functions(signature) AS (
    VALUES ('public.request_community_membership(text)'),
           ('public.search_masked_profiles(text,text,text,text,integer,integer)'),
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
       CASE WHEN rls IS NOT TRUE OR signed_out_read_grant IS NOT FALSE OR gated IS NOT TRUE
                      OR realtime <> (name = 'friend_requests') THEN 'REVIEW'
            ELSE 'MATCH' END AS status,
       json_build_object('gated',gated,'rls',rls,'anon_select_grant',signed_out_read_grant,'realtime',realtime) AS details
FROM tables
UNION ALL
SELECT signature, CASE WHEN signed_in AND NOT signed_out THEN 'MATCH' ELSE 'REVIEW' END,
       json_build_object('anon_execute',signed_out,'authenticated_execute',signed_in)
FROM grants
ORDER BY object_name;
