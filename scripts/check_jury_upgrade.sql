-- Read-only preflight. Run separately, before harden_security_prelaunch.sql.
-- Groups by problem without returning names, voter identifiers or vote contents.
-- Older installations may not yet have the voter_calibrations column.
WITH source AS (
    SELECT coalesce((to_jsonb(e)->>'jury_history_incomplete')::boolean,false) AS held,
           status, approvals, rejections, lower(trim(submitted_by)) AS author,
           ARRAY(SELECT lower(trim(v)) FROM unnest(e.voters) v) AS participants,
           coalesce(to_jsonb(e)->'voter_calibrations', '[]'::jsonb) AS history
    FROM public.community_exercises e
), normalized AS (
    SELECT *, CASE WHEN jsonb_typeof(history) = 'array' THEN history ELSE '[]'::jsonb END AS entries
    FROM source
), checked AS (
    SELECT status, approvals, rejections, cardinality(participants) AS voter_count,
           jsonb_array_length(entries) AS calibration_count,
           coalesce(approvals = 1 AND author ~ '^[0-9a-f]{64}$'
             AND author = participants[1] AND rejections >= 0
             AND cardinality(participants) = 1 + rejections
             AND (SELECT count(DISTINCT v) FROM unnest(participants) v) = cardinality(participants)
             AND ((status = 'pending' AND rejections = 0)
                  OR (status IN ('pending','rejected') AND history = '[]'::jsonb)), false) AS auto_repair,
           held, coalesce(status IN ('pending','certified') AND approvals IN (2,3)
             AND rejections = 0 AND cardinality(participants) = approvals
             AND jsonb_array_length(entries) < approvals
             AND (SELECT count(DISTINCT v) FROM unnest(participants) v) = approvals
             AND (author IS NULL OR author = 'anonymous' OR author = ANY(participants)),false) AS can_hold,
           array_remove(ARRAY[
             CASE WHEN jsonb_typeof(history) <> 'array' THEN 'invalid_history' END,
             CASE WHEN jsonb_array_length(entries) IS DISTINCT FROM approvals THEN 'approval_count' END,
             CASE WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(entries) c
                   WHERE CASE WHEN jsonb_typeof(c) <> 'object' THEN true
                              ELSE (c - ARRAY['voter','cns','axial','scalar','muscles']) <> '{}'::jsonb END)
                  THEN 'unexpected_fields' END,
             CASE WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(entries) c
                   WHERE c ? 'voter' AND NOT EXISTS (SELECT 1 FROM unnest(participants) v
                                                    WHERE v = lower(trim(c->>'voter'))))
                  THEN 'unknown_voter' END,
             CASE WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(entries) c
                   WHERE c ? 'voter' GROUP BY lower(trim(c->>'voter')) HAVING count(*) > 1)
                  THEN 'duplicate_voter' END,
             CASE WHEN author <> 'anonymous' AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(entries) c
                   WHERE lower(trim(c->>'voter')) = author) THEN 'missing_author' END,
             CASE WHEN author <> 'anonymous' AND NOT EXISTS (SELECT 1 FROM unnest(participants) v WHERE v = author)
                  THEN 'author_outside_roster' END,
             CASE WHEN (SELECT count(DISTINCT v) FROM unnest(participants) v) <> cardinality(participants)
                  THEN 'invalid_roster' END
           ], NULL) AS issues
    FROM normalized
)
SELECT status, approvals, rejections, voter_count, calibration_count, auto_repair, issues,
       CASE WHEN auto_repair THEN 'recover_author'
            WHEN issues <@ ARRAY['approval_count','missing_author'] AND (held OR can_hold)
                THEN CASE WHEN held THEN 'held' ELSE 'preserve_and_hold' END
            ELSE 'review' END AS migration_action,
       count(*) AS affected_rows
FROM checked WHERE cardinality(issues) > 0
GROUP BY 1,2,3,4,5,6,7,8
ORDER BY auto_repair, affected_rows DESC;
