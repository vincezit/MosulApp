-- Run this whole file as the database owner in a fresh Supabase SQL Editor query.
-- No data writes. Only aggregate counts go into the transaction-local setting.
BEGIN READ ONLY;
DO $check$
DECLARE
    item record;
    parts text[] := '{}';
    report jsonb := '[]'::jsonb;
BEGIN
    -- Tables created inside a failed migration may not exist after rollback.
    FOR item IN SELECT * FROM (VALUES
        ('private.profile_credentials', 'pubkey'),
        ('private.profile_auth_subjects', 'pubkey'),
        ('public.league_standings', 'pubkey'),
        ('public.friend_requests', 'sender_pubkey'),
        ('public.friend_requests', 'receiver_pubkey'),
        ('public.user_blocks', 'blocker_pubkey'),
        ('public.user_blocks', 'blocked_pubkey'),
        ('public.community_routes', 'creator_id'),
        ('public.route_efforts', 'user_id'),
        ('public.community_exercises', 'submitted_by'),
        ('public.community_exercises', 'voters')
    ) AS sources(rel, field) LOOP
        IF to_regclass(item.rel) IS NULL THEN CONTINUE; END IF;
        parts := array_append(parts, format('SELECT %L AS source, %s AS raw_key FROM %s %s',
            item.rel || '.' || item.field,
            CASE WHEN item.field = 'voters' THEN 'unnest(voters)::text' ELSE format('%I::text',item.field) END,
            item.rel,
            CASE WHEN item.field = 'submitted_by' THEN 'WHERE submitted_by <> ''anonymous''' ELSE '' END));
    END LOOP;

    IF cardinality(parts) > 0 THEN
        EXECUTE format($query$
            WITH refs AS (%s), missing AS (
                SELECT source, lower(trim(raw_key)) AS k FROM refs
                WHERE raw_key IS NOT NULL AND NOT EXISTS (
                    SELECT 1 FROM public.profiles p WHERE lower(trim(p.pubkey)) = lower(trim(raw_key)))
            ), classified AS (
                SELECT source, k, CASE
                    WHEN k = '' THEN 'blank'
                    WHEN k IN ('anonymous','author','peer','local','deleted') THEN 'placeholder'
                    WHEN k ~ '^sim_' OR k ~ '^0{62}[0-9a-f]{2}$' THEN 'simulated_format'
                    WHEN k ~ '^[0-9a-f]{64}$' THEN 'missing_profile_key'
                    WHEN EXISTS (SELECT 1 FROM public.profiles p WHERE p.id::text = k) THEN 'matches_profile_uuid'
                    WHEN k ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN 'other_uuid'
                    ELSE 'other_format' END AS key_type
                FROM missing
            )
            SELECT coalesce(jsonb_agg(to_jsonb(g)), '[]'::jsonb) FROM (
                SELECT source, key_type, count(*) AS references_found, count(DISTINCT k) AS distinct_keys
                FROM classified GROUP BY source, key_type
            ) g
        $query$, array_to_string(parts,' UNION ALL ')) INTO report;
    END IF;
    PERFORM set_config('strengthopti.orphan_summary',report::text,true);
END $check$;

SELECT * FROM jsonb_to_recordset(current_setting('strengthopti.orphan_summary')::jsonb)
    AS issues(source text, key_type text, references_found bigint, distinct_keys bigint)
ORDER BY source, key_type;
COMMIT;
