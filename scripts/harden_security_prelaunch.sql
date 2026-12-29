-- Mosul database installation and upgrade. Run this entire file in one
-- Supabase SQL Editor session as the database owner. It builds fresh tables or
-- upgrades existing ones. Any ambiguous binding, orphan or unknown access
-- policy aborts the transaction so the operator can reconcile the records.
BEGIN;
SET LOCAL search_path = pg_catalog, public, extensions;
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.profiles (
    id uuid PRIMARY KEY, pubkey text NOT NULL, name text,
    stats_payload jsonb, updated_at timestamptz NOT NULL DEFAULT now(),
    gym_id text, gym_name text, is_gym_visible boolean DEFAULT false
);
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS gym_id text,
    ADD COLUMN IF NOT EXISTS gym_name text,
    ADD COLUMN IF NOT EXISTS is_gym_visible boolean DEFAULT false,
    ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS gym_avatar_state jsonb,
    ADD COLUMN IF NOT EXISTS claim_secret_hash text;
CREATE TABLE IF NOT EXISTS public.friend_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_pubkey text NOT NULL, receiver_pubkey text NOT NULL,
    sender_name text, status text NOT NULL DEFAULT 'pending',
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (sender_pubkey, receiver_pubkey)
);
ALTER TABLE public.friend_requests
    ADD COLUMN IF NOT EXISTS sender_name text,
    ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE TABLE IF NOT EXISTS public.league_standings (
    pubkey TEXT NOT NULL,
    month_id TEXT NOT NULL,                             -- e.g. '2026-11'
    user_name TEXT NOT NULL DEFAULT 'Anonymous Lifter',
    league_tier TEXT NOT NULL DEFAULT 'Bronze',         -- 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'
    points INTEGER NOT NULL DEFAULT 0,                  -- Exact monthly Power Score
    prev_month_points INTEGER NOT NULL DEFAULT 0,       -- Score from previous month for rollover settlement
    species_icon TEXT DEFAULT '🏋️',
    rank_name TEXT DEFAULT 'Lifter',
    logo_id TEXT DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    PRIMARY KEY (pubkey, month_id),
    CONSTRAINT chk_league_standings_points CHECK (points >= 0 AND points <= 250000)
);

-- Indexes for lightning fast standings & tier filtering
CREATE INDEX IF NOT EXISTS idx_league_standings_month_tier ON public.league_standings(month_id, league_tier, points DESC);
CREATE INDEX IF NOT EXISTS idx_league_standings_pubkey ON public.league_standings(pubkey);

CREATE TABLE IF NOT EXISTS public.community_exercises (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'strength',
    equipment TEXT NOT NULL DEFAULT 'dumbbell',
    muscles JSONB NOT NULL DEFAULT '{}'::jsonb,
    cns NUMERIC NOT NULL DEFAULT 0.5,
    axial NUMERIC NOT NULL DEFAULT 0.0,
    scalar NUMERIC NOT NULL DEFAULT 0.5,
    submitted_by TEXT,
    status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'certified' | 'rejected'
    approvals INTEGER NOT NULL DEFAULT 1,
    rejections INTEGER NOT NULL DEFAULT 0,
    voters TEXT[] NOT NULL DEFAULT '{}',
    voter_calibrations JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Anti-Duplicate Enforcer: Case-insensitive, trimmed unique index
CREATE UNIQUE INDEX IF NOT EXISTS idx_community_exercises_lower_name 
ON public.community_exercises (LOWER(TRIM(name)));

ALTER TABLE public.community_exercises ADD COLUMN IF NOT EXISTS voter_calibrations jsonb NOT NULL DEFAULT '[]'::jsonb;
CREATE TABLE IF NOT EXISTS public.community_routes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id TEXT NOT NULL,
    name TEXT NOT NULL,
    city TEXT,
    distance_meters NUMERIC NOT NULL,
    elevation_gain_meters NUMERIC NOT NULL DEFAULT 0,
    encoded_polyline TEXT NOT NULL,
    start_lat DOUBLE PRECISION NOT NULL,
    start_lng DOUBLE PRECISION NOT NULL,
    end_lat DOUBLE PRECISION NOT NULL,
    end_lng DOUBLE PRECISION NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Create the Route Efforts Table (For PR / CR Leaderboards)
CREATE TABLE IF NOT EXISTS public.route_efforts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    route_id UUID NOT NULL REFERENCES public.community_routes(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    elapsed_seconds NUMERIC NOT NULL,
    moving_seconds NUMERIC NOT NULL,
    avg_pace_seconds NUMERIC NOT NULL,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. High-Performance Spatial & Lookup Indexes
-- Bounding box spatial search for nearby routes (within 5 km)
CREATE INDEX IF NOT EXISTS idx_community_routes_coords 
ON public.community_routes (start_lat, start_lng);

-- Fast search by city / regional zone (Tokyo, Hamburg, Munich, Varna, etc.)
CREATE INDEX IF NOT EXISTS idx_community_routes_city 
ON public.community_routes (LOWER(TRIM(city)));

-- User's created routes lookup
CREATE INDEX IF NOT EXISTS idx_community_routes_creator 
ON public.community_routes (creator_id);

-- Leaderboard ranking index: Fastest moving time for Course Records (CR)
CREATE INDEX IF NOT EXISTS idx_route_efforts_leaderboard 
ON public.route_efforts (route_id, moving_seconds ASC);

-- Personal Records (PR) lookup index for specific lifter/runner
CREATE INDEX IF NOT EXISTS idx_route_efforts_user 
ON public.route_efforts (route_id, user_id, moving_seconds ASC);

CREATE TABLE IF NOT EXISTS public.user_blocks (
    blocker_pubkey TEXT NOT NULL,
    blocked_pubkey TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    PRIMARY KEY (blocker_pubkey, blocked_pubkey),
    CONSTRAINT chk_user_blocks_distinct CHECK (lower(blocker_pubkey) <> lower(blocked_pubkey))
);
CREATE TABLE IF NOT EXISTS private.profile_credentials (
    pubkey TEXT PRIMARY KEY,
    secret_hash TEXT NOT NULL,
    hash_alg TEXT NOT NULL DEFAULT 'sha256',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
REVOKE ALL ON TABLE private.profile_credentials FROM PUBLIC, anon, authenticated;

-- A profile key and a historical Auth subject may each belong to one account.
CREATE TABLE IF NOT EXISTS private.profile_auth_subjects (
    subject uuid PRIMARY KEY,
    pubkey text NOT NULL
);
REVOKE ALL ON private.profile_auth_subjects FROM PUBLIC, anon, authenticated;
LOCK TABLE public.profiles, public.friend_requests, public.community_routes,
    public.route_efforts, public.community_exercises, public.league_standings,
    public.user_blocks, private.profile_credentials, private.profile_auth_subjects IN ACCESS EXCLUSIVE MODE;
DROP TRIGGER IF EXISTS trg_bind_profile_claim_secret ON public.profiles;
DROP TRIGGER IF EXISTS trg_sync_profile_rival_columns ON public.profiles;
DROP TRIGGER IF EXISTS trg_guard_community_exercise_update ON public.community_exercises;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.profiles
               WHERE id IS NULL OR pubkey IS NULL OR lower(trim(pubkey)) !~ '^[0-9a-f]{64}$')
       OR EXISTS (SELECT 1 FROM public.profiles GROUP BY id HAVING count(*) > 1)
       OR EXISTS (SELECT 1 FROM public.profiles GROUP BY lower(trim(pubkey)) HAVING count(*) > 1) THEN
        RAISE EXCEPTION 'Reconcile invalid or duplicate profile keys before upgrading';
    END IF;
    IF EXISTS (SELECT 1 FROM public.profiles p
               LEFT JOIN private.profile_credentials c ON c.pubkey = lower(trim(p.pubkey))
               WHERE p.claim_secret_hash IS NOT NULL AND (
                   p.claim_secret_hash !~ '^[0-9a-f]{32}$'
                   OR (c.pubkey IS NOT NULL AND
                       (c.hash_alg <> 'md5' OR c.secret_hash <> p.claim_secret_hash)))) THEN
        RAISE EXCEPTION 'Reconcile conflicting legacy credential bindings before upgrading';
    END IF;
END $$;
INSERT INTO private.profile_credentials(pubkey, secret_hash, hash_alg)
SELECT lower(trim(pubkey)), claim_secret_hash, 'md5' FROM public.profiles
WHERE claim_secret_hash IS NOT NULL
ON CONFLICT (pubkey) DO NOTHING;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.profiles p
               WHERE p.claim_secret_hash IS NOT NULL AND NOT EXISTS (
                   SELECT 1 FROM private.profile_credentials c WHERE c.pubkey = lower(trim(p.pubkey))
                     AND c.hash_alg = 'md5' AND c.secret_hash = p.claim_secret_hash)) THEN
        RAISE EXCEPTION 'Legacy credential copy incomplete';
    END IF;
    IF EXISTS (SELECT 1 FROM private.profile_credentials
               WHERE pubkey !~ '^[0-9a-f]{64}$' OR NOT (
                   (hash_alg = 'md5' AND secret_hash ~ '^[0-9a-f]{32}$') OR
                   (hash_alg = 'sha256' AND secret_hash ~ '^[0-9a-f]{64}$'))) THEN
        RAISE EXCEPTION 'Reconcile invalid private credentials before upgrading';
    END IF;
END $$;
UPDATE public.profiles SET claim_secret_hash = NULL, pubkey = lower(trim(pubkey))
WHERE claim_secret_hash IS NOT NULL OR pubkey <> lower(trim(pubkey));
CREATE UNIQUE INDEX IF NOT EXISTS strengthopti_profile_key_unique ON public.profiles (lower(trim(pubkey)));
CREATE UNIQUE INDEX IF NOT EXISTS strengthopti_friend_pair_unique ON public.friend_requests
    (lower(trim(sender_pubkey)), lower(trim(receiver_pubkey)));
INSERT INTO private.profile_auth_subjects(subject, pubkey)
SELECT p.id, p.pubkey FROM public.profiles p JOIN auth.users u ON u.id = p.id
ON CONFLICT (subject) DO NOTHING;

-- Accounts predating recovery tokens can still use their original Auth subject.
-- Preserve an existing claim from that bound subject if no verifier was copied.
INSERT INTO private.profile_credentials(pubkey, secret_hash, hash_alg)
SELECT p.pubkey, encode(digest((u.raw_user_meta_data->>'claim_secret') || ':' || p.pubkey, 'sha256'), 'hex'), 'sha256'
FROM public.profiles p JOIN auth.users u ON u.id = p.id
WHERE lower(trim(u.raw_user_meta_data->>'pubkey')) = p.pubkey
  AND nullif(u.raw_user_meta_data->>'claim_secret', '') IS NOT NULL
ON CONFLICT (pubkey) DO NOTHING;

-- Recover earlier Auth subjects that still present the same verified claim.
-- Metadata containing only a public identifier cannot establish a binding.
INSERT INTO private.profile_auth_subjects AS bindings(subject, pubkey)
SELECT u.id, c.pubkey
FROM auth.users u JOIN private.profile_credentials c
  ON c.pubkey = lower(trim(u.raw_user_meta_data->>'pubkey'))
WHERE nullif(u.raw_user_meta_data->>'claim_secret', '') IS NOT NULL AND
    CASE c.hash_alg
      WHEN 'sha256' THEN c.secret_hash = encode(digest((u.raw_user_meta_data->>'claim_secret') || ':' || c.pubkey, 'sha256'), 'hex')
      WHEN 'md5' THEN c.secret_hash = md5(u.raw_user_meta_data->>'claim_secret')
      ELSE false END
ON CONFLICT (subject) DO NOTHING;

ALTER TABLE public.community_exercises
    ADD COLUMN IF NOT EXISTS jury_history_incomplete boolean NOT NULL DEFAULT false;

-- Rejections add voters but never change the author's calibration. Recover a
-- missing single approval only with a matching first voter and complete roster.
-- Multiple approvals cannot be reconstructed from their aggregate median.
WITH first_vote AS (
    SELECT id, jsonb_build_array(jsonb_build_object(
        'voter', lower(trim(submitted_by)), 'cns', cns, 'axial', axial,
        'scalar', scalar, 'muscles', muscles)) AS calibration
    FROM public.community_exercises
    WHERE approvals = 1 AND lower(trim(submitted_by)) ~ '^[0-9a-f]{64}$'
      AND lower(trim(submitted_by)) = lower(trim(voters[1]))
      AND rejections >= 0 AND cardinality(voters) = 1 + rejections
      AND (SELECT count(DISTINCT lower(trim(v))) FROM unnest(voters) v) = cardinality(voters)
      AND ((status = 'pending' AND rejections = 0)
           OR (status IN ('pending','rejected') AND voter_calibrations = '[]'::jsonb))
)
UPDATE public.community_exercises e SET voter_calibrations = v.calibration
FROM first_vote v WHERE e.id = v.id AND e.voter_calibrations IS DISTINCT FROM v.calibration;

-- Existing social data must have an established owner before first-time
-- registration is allowed. Simulated opponents never own writable resources.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.community_exercises WHERE jsonb_typeof(voter_calibrations) IS DISTINCT FROM 'array') THEN
        RAISE EXCEPTION 'Reconcile invalid jury calibration history before upgrading. Run scripts/check_jury_upgrade.sql separately for a read-only summary';
    END IF;

    -- Some legacy clients wrote the totals without the individual approvals.
    -- Preserve the original aggregate and vote evidence. Never synthesize a
    -- sample from a multi-vote median or let another vote use a partial set.
    UPDATE public.community_exercises e SET jury_history_incomplete = true
    WHERE NOT e.jury_history_incomplete AND e.status IN ('pending','certified')
      AND e.approvals IN (2,3) AND e.rejections = 0
      AND jsonb_array_length(e.voter_calibrations) < e.approvals
      AND cardinality(e.voters) = e.approvals
      AND (SELECT count(DISTINCT lower(trim(v))) FROM unnest(e.voters) v) = e.approvals
      AND (e.submitted_by IS NULL OR e.submitted_by = 'anonymous' OR EXISTS (
          SELECT 1 FROM unnest(e.voters) v WHERE lower(trim(v)) = lower(trim(e.submitted_by))));

    IF EXISTS (SELECT 1 FROM public.community_exercises e
               WHERE (jsonb_array_length(e.voter_calibrations) IS DISTINCT FROM e.approvals
                      AND NOT (e.jury_history_incomplete AND jsonb_array_length(e.voter_calibrations) < e.approvals))
                 OR EXISTS (SELECT 1 FROM jsonb_array_elements(e.voter_calibrations) c
                            WHERE jsonb_typeof(c) <> 'object'
                               OR (c - ARRAY['voter','cns','axial','scalar','muscles']) <> '{}'::jsonb
                               OR (c ? 'voter' AND NOT EXISTS (
                                   SELECT 1 FROM unnest(e.voters) v WHERE lower(trim(v)) = lower(trim(c->>'voter')))))
                 OR EXISTS (SELECT 1 FROM jsonb_array_elements(e.voter_calibrations) c
                            WHERE c ? 'voter' GROUP BY lower(trim(c->>'voter')) HAVING count(*) > 1)
                 OR (NOT e.jury_history_incomplete AND e.submitted_by IS NOT NULL AND e.submitted_by <> 'anonymous' AND NOT EXISTS (
                     SELECT 1 FROM jsonb_array_elements(e.voter_calibrations) c
                     WHERE lower(trim(c->>'voter')) = lower(trim(e.submitted_by))))) THEN
        RAISE EXCEPTION 'Reconcile inconsistent jury calibration ownership or counts before upgrading. Run scripts/check_jury_upgrade.sql separately for a read-only summary';
    END IF;
    IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.pubkey !~ '^00000000'
               AND NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p.id)
               AND NOT EXISTS (SELECT 1 FROM private.profile_credentials c WHERE c.pubkey = p.pubkey)) THEN
        RAISE EXCEPTION 'Reconcile profiles without an Auth account or recovery credential';
    END IF;
    DECLARE
        missing_summary text;
    BEGIN
        WITH referenced AS (
            SELECT 'private.profile_credentials.pubkey' AS source, pubkey AS key FROM private.profile_credentials UNION ALL
            SELECT 'private.profile_auth_subjects.pubkey' AS source, pubkey AS key FROM private.profile_auth_subjects UNION ALL
            SELECT 'public.league_standings.pubkey' AS source, pubkey AS key FROM public.league_standings UNION ALL
            SELECT 'public.friend_requests.sender_pubkey' AS source, sender_pubkey AS key FROM public.friend_requests UNION ALL
            SELECT 'public.friend_requests.receiver_pubkey' AS source, receiver_pubkey AS key FROM public.friend_requests UNION ALL
            SELECT 'public.user_blocks.blocker_pubkey' AS source, blocker_pubkey AS key FROM public.user_blocks UNION ALL
            SELECT 'public.user_blocks.blocked_pubkey' AS source, blocked_pubkey AS key FROM public.user_blocks UNION ALL
            SELECT 'public.community_routes.creator_id' AS source, creator_id AS key FROM public.community_routes UNION ALL
            SELECT 'public.route_efforts.user_id' AS source, user_id AS key FROM public.route_efforts UNION ALL
            SELECT 'public.community_exercises.submitted_by' AS source, submitted_by AS key FROM public.community_exercises WHERE submitted_by <> 'anonymous' UNION ALL
            SELECT 'public.community_exercises.voters' AS source, unnest(voters) AS key FROM public.community_exercises
        ), missing AS (
            SELECT r.source, count(*) AS n FROM referenced r
            WHERE r.key IS NOT NULL AND NOT EXISTS (
                SELECT 1 FROM public.profiles p WHERE p.pubkey = lower(trim(r.key)))
            GROUP BY r.source
        )
        SELECT string_agg(source || '=' || n, ', ' ORDER BY source) INTO missing_summary FROM missing;
        IF missing_summary IS NOT NULL THEN
            RAISE EXCEPTION 'Reconcile orphaned community identities before upgrading (%). Run scripts/check_community_identities.sql separately.', missing_summary;
        END IF;
    END;
    IF EXISTS (SELECT 1 FROM public.profiles p JOIN private.profile_auth_subjects s ON s.subject = p.id
               WHERE s.pubkey <> p.pubkey) THEN
        RAISE EXCEPTION 'Reconcile conflicting Auth subject bindings before upgrading';
    END IF;
END $$;

CREATE OR REPLACE FUNCTION public.is_pubkey_owner(target_pubkey text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, extensions, pg_temp AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles p
        JOIN auth.users u ON u.id = auth.uid()
        LEFT JOIN private.profile_credentials c ON c.pubkey = p.pubkey
        WHERE p.pubkey = lower(trim(target_pubkey)) AND p.pubkey !~ '^00000000'
          AND NOT EXISTS (SELECT 1 FROM private.profile_auth_subjects s
              WHERE s.subject = u.id AND s.pubkey <> p.pubkey)
          AND (p.id = u.id OR (
            lower(trim(auth.jwt()->'user_metadata'->>'pubkey')) = p.pubkey AND
            nullif(auth.jwt()->'user_metadata'->>'claim_secret', '') IS NOT NULL AND
            CASE c.hash_alg
              WHEN 'sha256' THEN c.secret_hash =
                  encode(digest((auth.jwt()->'user_metadata'->>'claim_secret') || ':' || p.pubkey, 'sha256'), 'hex')
              WHEN 'md5' THEN c.secret_hash = md5(auth.jwt()->'user_metadata'->>'claim_secret')
              ELSE false END
          ))
    )
$$;
REVOKE ALL ON FUNCTION public.is_pubkey_owner(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_pubkey_owner(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.bind_profile_claim_secret()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, extensions, pg_temp AS $$
DECLARE
    pk text := lower(trim(NEW.pubkey));
    uid uuid := auth.uid();
    secret text := nullif(auth.jwt()->'user_metadata'->>'claim_secret', '');
    existing boolean;
BEGIN
    NEW.claim_secret_hash := NULL;
    NEW.updated_at := now();
    IF TG_OP = 'UPDATE' AND pk IS DISTINCT FROM OLD.pubkey THEN
        RAISE EXCEPTION 'Profile key is immutable';
    END IF;
    NEW.pubkey := pk;
    IF uid IS NULL THEN
        -- Only an administrative database role can write without an Auth session.
        RETURN NEW;
    END IF;
    PERFORM 1 FROM auth.users WHERE id = uid FOR KEY SHARE;
    IF NOT FOUND OR pk IS NULL OR pk !~ '^[0-9a-f]{64}$' OR pk ~ '^00000000' THEN
        RAISE EXCEPTION 'A current Auth account and valid key are required';
    END IF;
    IF NEW.id IS DISTINCT FROM uid AND
       (TG_OP = 'INSERT' OR NEW.id IS DISTINCT FROM OLD.id) THEN
        RAISE EXCEPTION 'Cannot assign another Auth subject';
    END IF;
    SELECT EXISTS (SELECT 1 FROM public.profiles WHERE pubkey = pk) INTO existing;
    IF existing THEN
        IF NOT public.is_pubkey_owner(pk) THEN RAISE EXCEPTION 'Forbidden'; END IF;
    ELSIF lower(trim(auth.jwt()->'user_metadata'->>'pubkey')) IS DISTINCT FROM pk OR
          secret IS NULL OR EXISTS (SELECT 1 FROM private.profile_credentials WHERE pubkey = pk) THEN
        RAISE EXCEPTION 'First registration requires matching new credentials';
    END IF;
    IF EXISTS (SELECT 1 FROM private.profile_auth_subjects s WHERE s.subject = uid AND s.pubkey <> pk) THEN
        RAISE EXCEPTION 'Auth account already bound';
    END IF;
    INSERT INTO private.profile_auth_subjects(subject, pubkey) VALUES (uid, pk)
    ON CONFLICT (subject) DO UPDATE SET pubkey = EXCLUDED.pubkey
    WHERE private.profile_auth_subjects.pubkey = EXCLUDED.pubkey;
    IF NOT FOUND THEN RAISE EXCEPTION 'Concurrent identity binding'; END IF;

    IF secret IS NOT NULL AND lower(trim(auth.jwt()->'user_metadata'->>'pubkey')) = pk THEN
        INSERT INTO private.profile_credentials(pubkey, secret_hash, hash_alg)
        VALUES (pk, encode(digest(secret || ':' || pk, 'sha256'), 'hex'), 'sha256')
        ON CONFLICT (pubkey) DO UPDATE SET secret_hash = EXCLUDED.secret_hash,
            hash_alg = EXCLUDED.hash_alg, updated_at = now()
        WHERE private.profile_credentials.hash_alg = 'md5'
          AND private.profile_credentials.secret_hash = md5(secret);
    END IF;
    RETURN NEW;
END $$;


-- Approval follows the verified profile key across Auth session recovery.
-- Existing real accounts enter review once. Never reset a moderator's decision.
CREATE UNIQUE INDEX IF NOT EXISTS mosul_profile_key_fk ON public.profiles(pubkey);
CREATE TABLE IF NOT EXISTS public.community_memberships (
    pubkey text PRIMARY KEY REFERENCES public.profiles(pubkey) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','suspended')),
    requested_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.community_memberships ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_memberships FROM PUBLIC, anon, authenticated;
INSERT INTO public.community_memberships(pubkey)
SELECT pubkey FROM public.profiles WHERE pubkey !~ '^00000000'
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION private.approved_member(pk text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT EXISTS (SELECT 1 FROM public.community_memberships m
                   WHERE m.pubkey = pk AND m.status = 'approved')
$$;

CREATE OR REPLACE FUNCTION private.approved_session()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE (p.id = auth.uid() OR p.pubkey = lower(trim(auth.jwt()->'user_metadata'->>'pubkey')))
          AND private.approved_member(p.pubkey) AND public.is_pubkey_owner(p.pubkey))
$$;
REVOKE ALL ON FUNCTION private.approved_session(), private.approved_member(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.approved_session(), private.approved_member(text) TO authenticated;

-- The only registration path. Reuse the normal profile trigger for credential
-- binding. No caller-supplied name, workout data or approval state is accepted.
CREATE OR REPLACE FUNCTION public.request_community_membership(p_pubkey text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    pk text := lower(trim(p_pubkey));
    decision text;
BEGIN
    IF pk IS NULL OR pk !~ '^[0-9a-f]{64}$' OR pk ~ '^00000000' THEN
        RAISE EXCEPTION 'Invalid account key';
    END IF;
    PERFORM 1 FROM auth.users WHERE id = auth.uid() FOR KEY SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Authentication required'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.pubkey = pk) THEN
        INSERT INTO public.profiles(id,pubkey,name,stats_payload)
        VALUES (auth.uid(),pk,'Lifter','{}'::jsonb) ON CONFLICT DO NOTHING;
    END IF;
    IF NOT public.is_pubkey_owner(pk) THEN RAISE EXCEPTION 'Forbidden'; END IF;
    SELECT m.status INTO decision FROM public.community_memberships m WHERE m.pubkey = pk;
    IF NOT FOUND THEN
        INSERT INTO public.community_memberships(pubkey) VALUES (pk) ON CONFLICT DO NOTHING;
        SELECT m.status INTO decision FROM public.community_memberships m WHERE m.pubkey = pk;
    END IF;
    RETURN decision;
END $$;
REVOKE ALL ON FUNCTION public.request_community_membership(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_community_membership(text) TO authenticated;

CREATE OR REPLACE FUNCTION private.profile_exists(pk text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT EXISTS (SELECT 1 FROM public.profiles WHERE pubkey = lower(trim(pk)))
$$;
CREATE OR REPLACE FUNCTION private.live_session()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid())
$$;
CREATE OR REPLACE FUNCTION private.pair_blocked(a text, b text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT EXISTS (SELECT 1 FROM public.user_blocks
        WHERE (lower(trim(blocker_pubkey)) = lower(trim(a)) AND lower(trim(blocked_pubkey)) = lower(trim(b)))
           OR (lower(trim(blocker_pubkey)) = lower(trim(b)) AND lower(trim(blocked_pubkey)) = lower(trim(a))))
$$;
CREATE OR REPLACE FUNCTION private.can_request(sender text, recipient text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT public.is_pubkey_owner(sender) AND NOT private.pair_blocked(sender, recipient)
       AND private.approved_member(lower(trim(recipient)))
$$;
CREATE OR REPLACE FUNCTION private.are_friends(a text, b text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT EXISTS (SELECT 1 FROM public.friend_requests f WHERE f.status = 'accepted'
        AND ((lower(trim(f.sender_pubkey)) = a AND lower(trim(f.receiver_pubkey)) = b)
          OR (lower(trim(f.sender_pubkey)) = b AND lower(trim(f.receiver_pubkey)) = a)))
$$;
CREATE OR REPLACE FUNCTION private.can_read_profile(target_key text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT public.is_pubkey_owner(target_key) OR EXISTS (
        SELECT 1 FROM public.profiles me WHERE public.is_pubkey_owner(me.pubkey)
        AND private.are_friends(me.pubkey, lower(trim(target_key)))
        AND NOT private.pair_blocked(me.pubkey, target_key))
$$;
-- Hold each referenced profile until the social write commits. Account removal
-- takes FOR UPDATE on the same row, so concurrent writes either precede cleanup
-- or see the missing profile. The order also applies to reciprocal requests.
CREATE OR REPLACE FUNCTION private.lock_social_profiles()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    keys text[];
    pk text;
BEGIN
    CASE TG_TABLE_NAME
        WHEN 'friend_requests' THEN keys := ARRAY[NEW.sender_pubkey, NEW.receiver_pubkey];
        WHEN 'user_blocks' THEN keys := ARRAY[NEW.blocker_pubkey, NEW.blocked_pubkey];
        WHEN 'league_standings' THEN keys := ARRAY[NEW.pubkey];
        WHEN 'community_routes' THEN keys := ARRAY[NEW.creator_id];
        WHEN 'route_efforts' THEN keys := ARRAY[NEW.user_id];
        WHEN 'community_exercises' THEN keys := ARRAY[NEW.submitted_by];
    END CASE;
    FOR pk IN SELECT DISTINCT lower(trim(k)) FROM unnest(keys) k ORDER BY 1 LOOP
        PERFORM 1 FROM public.profiles WHERE pubkey = pk FOR KEY SHARE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Referenced profile is unavailable'; END IF;
    END LOOP;
    RETURN NEW;
END $$;
DO $$
DECLARE
    item record;
BEGIN
    FOR item IN SELECT * FROM (VALUES
        ('friend_requests','INSERT OR UPDATE OF sender_pubkey, receiver_pubkey'),
        ('user_blocks','INSERT OR UPDATE OF blocker_pubkey, blocked_pubkey'),
        ('league_standings','INSERT OR UPDATE OF pubkey'),
        ('community_routes','INSERT OR UPDATE OF creator_id'),
        ('route_efforts','INSERT'),
        ('community_exercises','INSERT')
    ) AS config(rel, events) LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS lock_social_profiles ON public.%I', item.rel);
        EXECUTE format('CREATE TRIGGER lock_social_profiles BEFORE %s ON public.%I
                        FOR EACH ROW EXECUTE FUNCTION private.lock_social_profiles()', item.events, item.rel);
    END LOOP;
END $$;

-- Refuse unfamiliar policies. PostgreSQL combines permissive policies with OR.
-- Remove historical grants (including independent column grants and TRUNCATE).
DO $$
DECLARE
    rel record;
    existing_policy text;
    all_columns text;
BEGIN
    FOR rel IN SELECT * FROM (VALUES
        ('community_exercises', ARRAY[
            'Authenticated users can submit community_exercises',
            'Authors can delete pending community_exercises',
            'Authors can update pending community_exercises',
            'Public community_exercises insert',
            'Members community_exercises read',
            'Public community_exercises read',
            'Public community_exercises update'
        ]),
        ('community_routes', ARRAY[
            'Authenticated users can insert own community_routes',
            'Creators can delete own community_routes',
            'Creators can update own community_routes',
            'Public community_routes insert',
            'Members community_routes read',
            'Public community_routes read',
            'Public community_routes update'
        ]),
        ('friend_requests', ARRAY[
            'Anyone can delete friend_requests',
            'Anyone can insert friend_requests',
            'Anyone can read friend_requests',
            'Anyone can update friend_requests',
            'Participants can delete friend_requests',
            'Participants can read friend_requests',
            'Participants can update friend_requests',
            'Public can read friend_requests',
            'Users can insert own friend_requests'
        ]),
        ('league_standings', ARRAY[
            'Owners and friends read standings',
            'Public can view league standings',
            'Users can delete own league standings',
            'Users can insert own league standings',
            'Users can update own league standings',
            'Users can upsert own league standings'
        ]),
        ('profiles', ARRAY[
            'Owners and friends read profiles',
            'Public profiles are viewable by everyone',
            'Users can delete own profile',
            'Users can insert own profile',
            'Users can update own profile',
            'Users can upsert own profile by pubkey'
        ]),
        ('route_efforts', ARRAY[
            'Authenticated users can insert own route_efforts',
            'Public route_efforts insert',
            'Members route_efforts read',
            'Public route_efforts read',
            'Users can delete own route_efforts'
        ]),
        ('user_blocks', ARRAY[
            'Users can manage own blocks'
        ])
    ) AS expected(table_name, known_policies) LOOP
        FOR existing_policy IN SELECT policyname FROM pg_policies
            WHERE schemaname = 'public' AND tablename = rel.table_name LOOP
            IF existing_policy <> 'Approved session required' AND NOT existing_policy = ANY(rel.known_policies) THEN
                RAISE EXCEPTION 'Review unexpected policy % on % before upgrade', existing_policy, rel.table_name;
            END IF;
            EXECUTE format('DROP POLICY %I ON public.%I', existing_policy, rel.table_name);
        END LOOP;
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', rel.table_name);
        EXECUTE format('CREATE POLICY "Approved session required" ON public.%I AS RESTRICTIVE
            FOR ALL TO authenticated USING ((SELECT private.approved_session()))
            WITH CHECK ((SELECT private.approved_session()))', rel.table_name);
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', rel.table_name);
        SELECT string_agg(quote_ident(attname), ', ') INTO all_columns
        FROM pg_attribute WHERE attrelid = format('public.%I', rel.table_name)::regclass
            AND attnum > 0 AND NOT attisdropped;
        EXECUTE format('REVOKE ALL (%s) ON public.%I FROM PUBLIC, anon, authenticated', all_columns, rel.table_name);
    END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public.sync_profile_rival_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    current_month TEXT := to_char(timezone('utc', now()), 'YYYY-MM');
    payload_month TEXT;
    raw_ps TEXT;
    raw_lvl TEXT;
    raw_tier TEXT;
    parsed_ps INTEGER;
    parsed_lvl INTEGER;
BEGIN
    IF NEW.name IS NOT NULL THEN
        NEW.name := left(regexp_replace(NEW.name, E'[\\r\\n\\t<>]', '', 'g'), 40);
    END IF;

    IF NEW.stats_payload IS NOT NULL THEN
        IF octet_length(NEW.stats_payload::text) > 32768 THEN
            RAISE EXCEPTION 'stats_payload exceeds 32KB limit';
        END IF;

        payload_month := NEW.stats_payload -> 'currentMonth' ->> 'monthId';
        IF payload_month IS NULL OR payload_month = current_month THEN
            raw_ps := coalesce(
                NEW.stats_payload -> 'currentMonth' ->> 'powerScore',
                NEW.stats_payload ->> 'monthlyPowerScore',
                NEW.stats_payload ->> 'powerScore',
                NEW.stats_payload ->> 'powerScore30'
            );
            IF raw_ps IS NOT NULL AND trim(raw_ps) ~ '^\d+(\.\d+)?$' THEN
                parsed_ps := least(250000, greatest(0, floor(trim(raw_ps)::numeric)));
                NEW.power_score := parsed_ps;
            ELSE
                NEW.power_score := least(250000, greatest(0, coalesce(NEW.power_score, 0)));
            END IF;
        ELSE
            NEW.power_score := 0;
        END IF;

        raw_tier := coalesce(
            nullif(trim(NEW.stats_payload ->> 'leagueTier'), ''),
            nullif(trim(NEW.stats_payload ->> 'competitiveTier'), ''),
            NEW.league_tier,
            'Bronze'
        );
        IF raw_tier IN ('Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond') THEN
            NEW.league_tier := raw_tier;
        ELSE
            NEW.league_tier := 'Bronze';
        END IF;

        raw_lvl := NEW.stats_payload ->> 'level';
        IF raw_lvl IS NOT NULL AND trim(raw_lvl) ~ '^\d+(\.\d+)?$' THEN
            parsed_lvl := least(500, greatest(1, floor(trim(raw_lvl)::numeric)));
            NEW.level := parsed_lvl;
        ELSE
            NEW.level := least(500, greatest(1, coalesce(NEW.level, 1)));
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

-- Rebuild derived columns only during an upgrade from the older profile schema.
-- Re-running the installation must preserve existing profile timestamps and scores.
DO $$
DECLARE
    needs_backfill boolean;
BEGIN
    SELECT count(*) < 3 INTO needs_backfill FROM pg_attribute
    WHERE attrelid = 'public.profiles'::regclass
      AND attname IN ('level','power_score','league_tier') AND NOT attisdropped;
    ALTER TABLE public.profiles
        ADD COLUMN IF NOT EXISTS power_score integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS league_tier text NOT NULL DEFAULT 'Bronze',
        ADD COLUMN IF NOT EXISTS level integer NOT NULL DEFAULT 1;
    CREATE TRIGGER trg_sync_profile_rival_columns BEFORE INSERT OR UPDATE ON public.profiles
        FOR EACH ROW EXECUTE FUNCTION public.sync_profile_rival_columns();
    IF needs_backfill THEN
        UPDATE public.profiles SET stats_payload = stats_payload WHERE stats_payload IS NOT NULL;
    END IF;
END $$;
CREATE TRIGGER trg_bind_profile_claim_secret BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.bind_profile_claim_secret();

-- Profile and standings filters use these leaderboard indexes.
CREATE INDEX IF NOT EXISTS idx_profiles_power_score ON public.profiles (power_score DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_league_power_score ON public.profiles (LOWER(league_tier), power_score DESC);


-- Profiles constraints
DO $$
BEGIN
    ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS chk_profiles_power_score;
    ALTER TABLE public.profiles ADD CONSTRAINT chk_profiles_power_score CHECK (power_score >= 0 AND power_score <= 250000) NOT VALID;
    ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS chk_profiles_level;
    ALTER TABLE public.profiles ADD CONSTRAINT chk_profiles_level CHECK (level >= 1 AND level <= 500) NOT VALID;
    ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS chk_profiles_league_tier;
    ALTER TABLE public.profiles ADD CONSTRAINT chk_profiles_league_tier CHECK (league_tier IN ('Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond')) NOT VALID;
    ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS chk_profiles_payload_size;
    ALTER TABLE public.profiles ADD CONSTRAINT chk_profiles_payload_size CHECK (stats_payload IS NULL OR octet_length(stats_payload::text) <= 32768) NOT VALID;
END $$;

-- Harden profiles RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
ON public.profiles
FOR UPDATE
TO authenticated
USING (public.is_pubkey_owner(pubkey))
WITH CHECK (public.is_pubkey_owner(pubkey));

DROP POLICY IF EXISTS "Users can delete own profile" ON public.profiles;
-- Harden league_standings constraints, trigger, and RLS
DO $$
BEGIN
    ALTER TABLE public.league_standings DROP CONSTRAINT IF EXISTS chk_league_standings_points;
    ALTER TABLE public.league_standings ADD CONSTRAINT chk_league_standings_points CHECK (points >= 0 AND points <= 250000) NOT VALID;
    ALTER TABLE public.league_standings DROP CONSTRAINT IF EXISTS chk_league_standings_prev_points;
    ALTER TABLE public.league_standings ADD CONSTRAINT chk_league_standings_prev_points CHECK (prev_month_points >= 0 AND prev_month_points <= 250000) NOT VALID;
    ALTER TABLE public.league_standings DROP CONSTRAINT IF EXISTS chk_league_standings_month_id;
    ALTER TABLE public.league_standings ADD CONSTRAINT chk_league_standings_month_id CHECK (month_id ~ '^\d{4}-(0[1-9]|1[0-2])$') NOT VALID;
    ALTER TABLE public.league_standings DROP CONSTRAINT IF EXISTS chk_league_standings_tier;
    ALTER TABLE public.league_standings ADD CONSTRAINT chk_league_standings_tier CHECK (league_tier IN ('Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond')) NOT VALID;
END $$;

CREATE OR REPLACE FUNCTION public.guard_league_standings_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    curr_month TEXT := to_char(timezone('utc', now()), 'YYYY-MM');
    tier_order TEXT[] := ARRAY['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'];
    old_idx INTEGER;
    new_idx INTEGER;
BEGIN
    NEW.updated_at := timezone('utc', now());
    NEW.pubkey := lower(trim(coalesce(NEW.pubkey, '')));
    NEW.user_name := left(regexp_replace(coalesce(NEW.user_name, 'Anonymous Lifter'), E'[\\r\\n\\t<>]', '', 'g'), 40);
    IF NEW.logo_id IS NOT NULL AND NEW.logo_id !~ '^\d{0,3}$' THEN
        NEW.logo_id := '';
    END IF;

    IF NEW.month_id <> curr_month THEN
        RAISE EXCEPTION 'Writes are only allowed for the current UTC month (%)', curr_month;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE lower(p.pubkey) = NEW.pubkey) THEN
        RAISE EXCEPTION 'Profile must exist before writing league_standings';
    END IF;

    IF TG_OP = 'UPDATE' AND NEW.league_tier <> OLD.league_tier THEN
        old_idx := array_position(tier_order, OLD.league_tier);
        new_idx := array_position(tier_order, NEW.league_tier);
        IF old_idx IS NOT NULL AND new_idx IS NOT NULL AND abs(new_idx - old_idx) > 1 THEN
            RAISE EXCEPTION 'Multi-tier league jump is not permitted';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_league_standings_write ON public.league_standings;
CREATE TRIGGER trg_guard_league_standings_write
BEFORE INSERT OR UPDATE ON public.league_standings
FOR EACH ROW
EXECUTE FUNCTION public.guard_league_standings_write();

DROP POLICY IF EXISTS "Users can insert own league standings" ON public.league_standings;
CREATE POLICY "Users can insert own league standings"
ON public.league_standings
FOR INSERT
TO authenticated
WITH CHECK (
    public.is_pubkey_owner(pubkey)
    AND points >= 0 AND points <= 250000
    AND prev_month_points >= 0 AND prev_month_points <= 250000
    AND league_tier IN ('Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond')
    AND month_id = to_char(timezone('utc', now()), 'YYYY-MM')
);

DROP POLICY IF EXISTS "Users can update own league standings" ON public.league_standings;
CREATE POLICY "Users can update own league standings"
ON public.league_standings
FOR UPDATE
TO authenticated
USING (public.is_pubkey_owner(pubkey))
WITH CHECK (
    public.is_pubkey_owner(pubkey)
    AND points >= 0 AND points <= 250000
    AND prev_month_points >= 0 AND prev_month_points <= 250000
    AND league_tier IN ('Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond')
    AND month_id = to_char(timezone('utc', now()), 'YYYY-MM')
);

DROP POLICY IF EXISTS "Users can delete own league standings" ON public.league_standings;
CREATE POLICY "Users can delete own league standings"
ON public.league_standings
FOR DELETE
TO authenticated
USING (public.is_pubkey_owner(pubkey));

-- ------------------------------------------------------------------------------
-- 4. USER BLOCKS & FRIEND REQUESTS HARDENING
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can manage own blocks" ON public.user_blocks;
CREATE POLICY "Users can manage own blocks"
ON public.user_blocks
FOR ALL
TO authenticated
USING (public.is_pubkey_owner(blocker_pubkey))
WITH CHECK (
    public.is_pubkey_owner(blocker_pubkey)
    AND blocker_pubkey = lower(trim(blocker_pubkey)) AND blocked_pubkey = lower(trim(blocked_pubkey))
    AND private.profile_exists(blocked_pubkey)
    AND lower(blocked_pubkey) ~ '^[0-9a-f]{64}$'
);

CREATE OR REPLACE FUNCTION public.enforce_friend_request_transitions()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF lower(NEW.sender_pubkey) <> lower(OLD.sender_pubkey)
       OR lower(NEW.receiver_pubkey) <> lower(OLD.receiver_pubkey) THEN
        RAISE EXCEPTION 'sender_pubkey and receiver_pubkey are immutable';
    END IF;

    IF NEW.status = 'accepted' AND private.pair_blocked(OLD.receiver_pubkey, OLD.sender_pubkey) THEN
        RAISE EXCEPTION 'Friendship unavailable';
    END IF;
    IF NEW.status IN ('accepted', 'declined') THEN
        IF NOT public.is_pubkey_owner(OLD.receiver_pubkey) THEN
            RAISE EXCEPTION 'Only receiver_pubkey may accept or decline a friend request';
        END IF;
    ELSIF NEW.status = 'pending' THEN
        IF NOT public.is_pubkey_owner(OLD.sender_pubkey) OR OLD.status <> 'declined' THEN
            RAISE EXCEPTION 'Invalid friend request transition to pending';
        END IF;
        IF private.pair_blocked(OLD.receiver_pubkey, OLD.sender_pubkey) THEN
            RAISE EXCEPTION 'Recipient has blocked sender';
        END IF;
    ELSE
        RAISE EXCEPTION 'Invalid friend request status';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_friend_request_transitions ON public.friend_requests;
CREATE TRIGGER trg_enforce_friend_request_transitions
BEFORE UPDATE ON public.friend_requests
FOR EACH ROW
EXECUTE FUNCTION public.enforce_friend_request_transitions();

DROP POLICY IF EXISTS "Public can read friend_requests" ON public.friend_requests;
DROP POLICY IF EXISTS "Anyone can read friend_requests" ON public.friend_requests;
DROP POLICY IF EXISTS "Participants can read friend_requests" ON public.friend_requests;
CREATE POLICY "Participants can read friend_requests"
ON public.friend_requests
FOR SELECT
TO authenticated
USING (
    public.is_pubkey_owner(sender_pubkey)
    OR public.is_pubkey_owner(receiver_pubkey)
);

DROP POLICY IF EXISTS "Users can insert own friend_requests" ON public.friend_requests;
CREATE POLICY "Users can insert own friend_requests"
ON public.friend_requests
FOR INSERT
TO authenticated
WITH CHECK (
    public.is_pubkey_owner(sender_pubkey)
    AND status = 'pending'
    AND sender_pubkey = lower(trim(sender_pubkey))
    AND receiver_pubkey = lower(trim(receiver_pubkey))
    AND sender_pubkey <> receiver_pubkey
    AND lower(receiver_pubkey) ~ '^[0-9a-f]{64}$'
    AND private.can_request(sender_pubkey, receiver_pubkey)
);

DROP POLICY IF EXISTS "Participants can update friend_requests" ON public.friend_requests;
CREATE POLICY "Participants can update friend_requests"
ON public.friend_requests
FOR UPDATE
TO authenticated
USING (
    public.is_pubkey_owner(sender_pubkey)
    OR public.is_pubkey_owner(receiver_pubkey)
)
WITH CHECK (
    (public.is_pubkey_owner(sender_pubkey) OR public.is_pubkey_owner(receiver_pubkey))
    AND status IN ('pending', 'accepted', 'declined')
);

DROP POLICY IF EXISTS "Participants can delete friend_requests" ON public.friend_requests;
CREATE POLICY "Participants can delete friend_requests"
ON public.friend_requests
FOR DELETE
TO authenticated
USING (
    public.is_pubkey_owner(sender_pubkey)
    OR public.is_pubkey_owner(receiver_pubkey)
);

-- ------------------------------------------------------------------------------
-- 5. COMMUNITY EXERCISES HARDENING + ATOMIC JURY VOTING RPC
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    ALTER TABLE public.community_exercises DROP CONSTRAINT IF EXISTS chk_comm_ex_cns;
    ALTER TABLE public.community_exercises ADD CONSTRAINT chk_comm_ex_cns CHECK (cns >= 0 AND cns <= 2) NOT VALID;
    ALTER TABLE public.community_exercises DROP CONSTRAINT IF EXISTS chk_comm_ex_axial;
    ALTER TABLE public.community_exercises ADD CONSTRAINT chk_comm_ex_axial CHECK (axial >= 0 AND axial <= 2) NOT VALID;
    ALTER TABLE public.community_exercises DROP CONSTRAINT IF EXISTS chk_comm_ex_scalar;
    ALTER TABLE public.community_exercises ADD CONSTRAINT chk_comm_ex_scalar CHECK (scalar >= 0.1 AND scalar <= 5) NOT VALID;
    ALTER TABLE public.community_exercises DROP CONSTRAINT IF EXISTS chk_comm_ex_status;
    ALTER TABLE public.community_exercises ADD CONSTRAINT chk_comm_ex_status CHECK (status IN ('pending', 'certified', 'rejected')) NOT VALID;
    ALTER TABLE public.community_exercises DROP CONSTRAINT IF EXISTS chk_comm_ex_counts;
    ALTER TABLE public.community_exercises ADD CONSTRAINT chk_comm_ex_counts CHECK (approvals >= 0 AND rejections >= 0) NOT VALID;
    ALTER TABLE public.community_exercises DROP CONSTRAINT IF EXISTS chk_comm_ex_name_len;
    ALTER TABLE public.community_exercises ADD CONSTRAINT chk_comm_ex_name_len CHECK (char_length(name) BETWEEN 2 AND 100) NOT VALID;
    ALTER TABLE public.community_exercises DROP CONSTRAINT IF EXISTS chk_comm_ex_muscles_len;
    ALTER TABLE public.community_exercises ADD CONSTRAINT chk_comm_ex_muscles_len CHECK (octet_length(muscles::text) <= 8192) NOT VALID;
    ALTER TABLE public.community_exercises DROP CONSTRAINT IF EXISTS chk_comm_ex_calibs_len;
    ALTER TABLE public.community_exercises ADD CONSTRAINT chk_comm_ex_calibs_len CHECK (octet_length(voter_calibrations::text) <= 32768) NOT VALID;
END $$;

CREATE OR REPLACE FUNCTION public.guard_community_exercise_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.jury_history_incomplete := false;
        NEW.voter_calibrations := jsonb_build_array(jsonb_build_object(
            'voter', lower(trim(NEW.submitted_by)), 'cns', NEW.cns, 'axial', NEW.axial,
            'scalar', NEW.scalar, 'muscles', NEW.muscles));
        RETURN NEW;
    END IF;
    -- A custom GUC only supplies the context. The effective role must also
    -- belong to one of the two security-definer routines that edit vote state.
    IF current_setting('app.jury_rpc', true) = 'on' AND EXISTS (
        SELECT 1 FROM pg_catalog.pg_proc WHERE pg_catalog.pg_get_userbyid(proowner) = current_user
        AND oid IN ('public.cast_exercise_jury_vote(text,text,numeric,numeric,numeric,jsonb)'::regprocedure,
                    'public.delete_my_cloud_account(text)'::regprocedure)
    ) THEN
        RETURN NEW;
    END IF;
    IF OLD.jury_history_incomplete OR NEW.jury_history_incomplete IS DISTINCT FROM OLD.jury_history_incomplete THEN
        RAISE EXCEPTION 'Legacy jury history requires review';
    END IF;
    IF OLD.status <> 'pending' THEN
        RAISE EXCEPTION 'Certified or rejected exercises are immutable';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status
       OR NEW.approvals IS DISTINCT FROM OLD.approvals
       OR NEW.rejections IS DISTINCT FROM OLD.rejections
       OR NEW.voters IS DISTINCT FROM OLD.voters
       OR NEW.voter_calibrations IS DISTINCT FROM OLD.voter_calibrations
       OR NEW.submitted_by IS DISTINCT FROM OLD.submitted_by THEN
        RAISE EXCEPTION 'Vote and status fields can only be modified via cast_exercise_jury_vote';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_community_exercise_update ON public.community_exercises;
CREATE TRIGGER trg_guard_community_exercise_update
BEFORE INSERT OR UPDATE ON public.community_exercises
FOR EACH ROW
EXECUTE FUNCTION public.guard_community_exercise_update();

DROP POLICY IF EXISTS "Public community_exercises insert" ON public.community_exercises;
DROP POLICY IF EXISTS "Authenticated users can submit community_exercises" ON public.community_exercises;
CREATE POLICY "Authenticated users can submit community_exercises"
ON public.community_exercises
FOR INSERT
TO authenticated
WITH CHECK (
    public.is_pubkey_owner(submitted_by)
    AND status = 'pending'
    AND approvals = 1
    AND rejections = 0
    AND voters = ARRAY[lower(trim(submitted_by))]
);

DROP POLICY IF EXISTS "Public community_exercises update" ON public.community_exercises;
DROP POLICY IF EXISTS "Authors can update pending community_exercises" ON public.community_exercises;
CREATE POLICY "Authors can update pending community_exercises"
ON public.community_exercises
FOR UPDATE
TO authenticated
USING (status = 'pending' AND public.is_pubkey_owner(submitted_by))
WITH CHECK (status = 'pending' AND public.is_pubkey_owner(submitted_by));

DROP POLICY IF EXISTS "Authors can delete pending community_exercises" ON public.community_exercises;
CREATE POLICY "Authors can delete pending community_exercises"
ON public.community_exercises
FOR DELETE
TO authenticated
USING (status = 'pending' AND public.is_pubkey_owner(submitted_by));

CREATE OR REPLACE FUNCTION public.cast_exercise_jury_vote(
    p_exercise_id TEXT,
    p_vote TEXT,
    p_cns NUMERIC DEFAULT NULL,
    p_axial NUMERIC DEFAULT NULL,
    p_scalar NUMERIC DEFAULT NULL,
    p_muscles JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    caller_pk TEXT := lower(trim(coalesce(auth.jwt() -> 'user_metadata' ->> 'pubkey', '')));
    ex_row public.community_exercises%ROWTYPE;
    clean_vote TEXT := lower(trim(coalesce(p_vote, '')));
    safe_cns NUMERIC;
    safe_axial NUMERIC;
    safe_scalar NUMERIC;
    safe_muscles JSONB;
    calibs JSONB;
    new_calib JSONB;
    total_votes INTEGER;
    med_cns NUMERIC;
    med_axial NUMERIC;
    med_scalar NUMERIC;
    med_muscles JSONB;
    m_key TEXT;
    m_med NUMERIC;
BEGIN
    PERFORM 1 FROM public.profiles WHERE pubkey = caller_pk FOR KEY SHARE;
    IF NOT FOUND OR NOT public.is_pubkey_owner(caller_pk) OR NOT private.approved_member(caller_pk) THEN
        RAISE EXCEPTION 'Unauthorized voter session';
    END IF;
    IF clean_vote NOT IN ('approve', 'reject') THEN
        RAISE EXCEPTION 'Invalid vote value';
    END IF;

    SELECT * INTO ex_row
    FROM public.community_exercises
    WHERE id = p_exercise_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'not_found');
    END IF;

    IF ex_row.jury_history_incomplete THEN
        RETURN jsonb_build_object('error', 'jury_history_incomplete');
    END IF;
    IF ex_row.status <> 'pending' THEN
        RETURN to_jsonb(ex_row);
    END IF;

    IF lower(trim(coalesce(ex_row.submitted_by, ''))) = caller_pk THEN
        RETURN to_jsonb(ex_row) || jsonb_build_object('error', 'author_cannot_vote');
    END IF;

    IF caller_pk = ANY(ARRAY(SELECT lower(trim(v)) FROM unnest(coalesce(ex_row.voters, '{}'::text[])) AS v)) THEN
        RETURN to_jsonb(ex_row);
    END IF;

    ex_row.voters := array_append(coalesce(ex_row.voters, '{}'::text[]), caller_pk);
    calibs := coalesce(ex_row.voter_calibrations, '[]'::jsonb);
    IF jsonb_typeof(calibs) <> 'array' OR jsonb_array_length(calibs) = 0 THEN
        calibs := jsonb_build_array(jsonb_build_object(
            'voter', coalesce(ex_row.submitted_by, 'author'),
            'cns', coalesce(ex_row.cns, 0.5),
            'axial', coalesce(ex_row.axial, 0.0),
            'scalar', coalesce(ex_row.scalar, 0.5),
            'muscles', coalesce(ex_row.muscles, '{}'::jsonb)
        ));
    END IF;

    IF clean_vote = 'approve' THEN
        ex_row.approvals := coalesce(ex_row.approvals, 0) + 1;
        safe_cns := least(1.0, greatest(0.1, coalesce(p_cns, ex_row.cns, 0.5)));
        safe_axial := least(1.0, greatest(0.0, coalesce(p_axial, ex_row.axial, 0.0)));
        safe_scalar := least(3.0, greatest(0.2, coalesce(p_scalar, ex_row.scalar, 0.5)));
        safe_muscles := CASE
            WHEN p_muscles IS NOT NULL AND jsonb_typeof(p_muscles) = 'object' AND octet_length(p_muscles::text) <= 4096 THEN p_muscles
            ELSE coalesce(ex_row.muscles, '{}'::jsonb)
        END;

        new_calib := jsonb_build_object(
            'voter', caller_pk,
            'cns', safe_cns,
            'axial', safe_axial,
            'scalar', safe_scalar,
            'muscles', safe_muscles
        );
        calibs := calibs || jsonb_build_array(new_calib);

        SELECT
            round(percentile_cont(0.5) WITHIN GROUP (ORDER BY least(1.0, greatest(0.1, coalesce((elem->>'cns')::numeric, 0.5))))::numeric, 2),
            round(percentile_cont(0.5) WITHIN GROUP (ORDER BY least(1.0, greatest(0.0, coalesce((elem->>'axial')::numeric, 0.0))))::numeric, 2),
            round(percentile_cont(0.5) WITHIN GROUP (ORDER BY least(3.0, greatest(0.2, coalesce((elem->>'scalar')::numeric, 0.5))))::numeric, 2)
        INTO med_cns, med_axial, med_scalar
        FROM jsonb_array_elements(calibs) AS elem;

        med_muscles := '{}'::jsonb;
        FOR m_key IN
            SELECT DISTINCT k
            FROM jsonb_array_elements(calibs) AS elem,
                 LATERAL jsonb_object_keys(coalesce(elem->'muscles', '{}'::jsonb)) AS k
            LIMIT 32
        LOOP
            SELECT round(percentile_cont(0.5) WITHIN GROUP (ORDER BY least(1.0, greatest(0.0, coalesce((elem->'muscles'->>m_key)::numeric, 0))))::numeric, 3)
            INTO m_med
            FROM jsonb_array_elements(calibs) AS elem
            WHERE elem->'muscles' ? m_key AND (elem->'muscles'->>m_key) ~ '^\d+(\.\d+)?$';
            IF m_med IS NOT NULL AND m_med > 0 THEN
                med_muscles := med_muscles || jsonb_build_object(m_key, m_med);
            END IF;
        END LOOP;

        ex_row.cns := coalesce(med_cns, ex_row.cns);
        ex_row.axial := coalesce(med_axial, ex_row.axial);
        ex_row.scalar := coalesce(med_scalar, ex_row.scalar);
        IF med_muscles <> '{}'::jsonb THEN
            ex_row.muscles := med_muscles;
        END IF;
    ELSE
        ex_row.rejections := coalesce(ex_row.rejections, 0) + 1;
    END IF;

    total_votes := ex_row.approvals + ex_row.rejections;
    IF ex_row.approvals >= 3 AND (ex_row.approvals::numeric / greatest(1, total_votes)) >= 0.75 THEN
        ex_row.status := 'certified';
    ELSIF ex_row.rejections >= 3 AND (ex_row.rejections::numeric / greatest(1, total_votes)) > 0.5 THEN
        ex_row.status := 'rejected';
    END IF;

    PERFORM set_config('app.jury_rpc', 'on', true);
    UPDATE public.community_exercises
    SET approvals = ex_row.approvals,
        rejections = ex_row.rejections,
        voters = ex_row.voters,
        voter_calibrations = calibs,
        status = ex_row.status,
        cns = ex_row.cns,
        axial = ex_row.axial,
        scalar = ex_row.scalar,
        muscles = ex_row.muscles
    WHERE id = p_exercise_id;

    RETURN to_jsonb(ex_row) || jsonb_build_object('voter_calibrations', calibs);
END;
$$;

REVOKE ALL ON FUNCTION public.cast_exercise_jury_vote(TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cast_exercise_jury_vote(TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, JSONB) TO authenticated;

-- ------------------------------------------------------------------------------
-- 6. COMMUNITY ROUTES & ROUTE EFFORTS HARDENING
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    ALTER TABLE public.community_routes DROP CONSTRAINT IF EXISTS chk_routes_coords;
    ALTER TABLE public.community_routes ADD CONSTRAINT chk_routes_coords CHECK (
        start_lat BETWEEN -90 AND 90 AND end_lat BETWEEN -90 AND 90
        AND start_lng BETWEEN -180 AND 180 AND end_lng BETWEEN -180 AND 180
    ) NOT VALID;
    ALTER TABLE public.community_routes DROP CONSTRAINT IF EXISTS chk_routes_distance;
    ALTER TABLE public.community_routes ADD CONSTRAINT chk_routes_distance CHECK (distance_meters > 0 AND distance_meters <= 500000) NOT VALID;
    ALTER TABLE public.community_routes DROP CONSTRAINT IF EXISTS chk_routes_elevation;
    ALTER TABLE public.community_routes ADD CONSTRAINT chk_routes_elevation CHECK (elevation_gain_meters >= 0 AND elevation_gain_meters <= 30000) NOT VALID;
    ALTER TABLE public.community_routes DROP CONSTRAINT IF EXISTS chk_routes_name_len;
    ALTER TABLE public.community_routes ADD CONSTRAINT chk_routes_name_len CHECK (char_length(name) BETWEEN 1 AND 120) NOT VALID;
    ALTER TABLE public.community_routes DROP CONSTRAINT IF EXISTS chk_routes_poly_len;
    ALTER TABLE public.community_routes ADD CONSTRAINT chk_routes_poly_len CHECK (char_length(encoded_polyline) <= 32768) NOT VALID;

    ALTER TABLE public.route_efforts DROP CONSTRAINT IF EXISTS chk_efforts_times;
    ALTER TABLE public.route_efforts ADD CONSTRAINT chk_efforts_times CHECK (
        moving_seconds > 0 AND moving_seconds <= 604800
        AND elapsed_seconds >= moving_seconds AND elapsed_seconds <= 604800
        AND avg_pace_seconds > 0 AND avg_pace_seconds <= 36000
    ) NOT VALID;
END $$;

CREATE OR REPLACE FUNCTION public.guard_community_route_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    IF lower(trim(coalesce(NEW.creator_id, ''))) <> lower(trim(coalesce(OLD.creator_id, ''))) THEN
        RAISE EXCEPTION 'creator_id is immutable';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_community_route_update ON public.community_routes;
CREATE TRIGGER trg_guard_community_route_update
BEFORE UPDATE ON public.community_routes
FOR EACH ROW
EXECUTE FUNCTION public.guard_community_route_update();

CREATE OR REPLACE FUNCTION public.guard_route_effort_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    route_dist NUMERIC;
BEGIN
    SELECT distance_meters INTO route_dist
    FROM public.community_routes
    WHERE id = NEW.route_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Target route does not exist';
    END IF;

    -- Plausibility cap: 25 m/s (90 km/h) max across running/cycling/skating
    IF (route_dist / NEW.moving_seconds) > 25.0 THEN
        RAISE EXCEPTION 'Implausible effort velocity';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_route_effort_insert ON public.route_efforts;
CREATE TRIGGER trg_guard_route_effort_insert
BEFORE INSERT ON public.route_efforts
FOR EACH ROW
EXECUTE FUNCTION public.guard_route_effort_insert();

DROP POLICY IF EXISTS "Public community_routes insert" ON public.community_routes;
DROP POLICY IF EXISTS "Authenticated users can insert own community_routes" ON public.community_routes;
CREATE POLICY "Authenticated users can insert own community_routes"
ON public.community_routes
FOR INSERT
TO authenticated
WITH CHECK (public.is_pubkey_owner(creator_id));

DROP POLICY IF EXISTS "Public community_routes update" ON public.community_routes;
DROP POLICY IF EXISTS "Creators can update own community_routes" ON public.community_routes;
CREATE POLICY "Creators can update own community_routes"
ON public.community_routes
FOR UPDATE
TO authenticated
USING (public.is_pubkey_owner(creator_id))
WITH CHECK (public.is_pubkey_owner(creator_id));

DROP POLICY IF EXISTS "Creators can delete own community_routes" ON public.community_routes;
CREATE POLICY "Creators can delete own community_routes"
ON public.community_routes
FOR DELETE
TO authenticated
USING (public.is_pubkey_owner(creator_id));

DROP POLICY IF EXISTS "Public route_efforts insert" ON public.route_efforts;
DROP POLICY IF EXISTS "Authenticated users can insert own route_efforts" ON public.route_efforts;
CREATE POLICY "Authenticated users can insert own route_efforts"
ON public.route_efforts
FOR INSERT
TO authenticated
WITH CHECK (public.is_pubkey_owner(user_id));

DROP POLICY IF EXISTS "Users can delete own route_efforts" ON public.route_efforts;
CREATE POLICY "Users can delete own route_efforts"
ON public.route_efforts
FOR DELETE
TO authenticated
USING (public.is_pubkey_owner(user_id));

-- ------------------------------------------------------------------------------
-- The caller can see the returned new row during INSERT ... RETURNING even
-- though a STABLE function cannot see that row in the statement snapshot.
CREATE POLICY "Owners and friends read profiles" ON public.profiles FOR SELECT TO authenticated
USING ((id = auth.uid() AND private.live_session()) OR (private.approved_member(pubkey) AND private.can_read_profile(pubkey)));
CREATE POLICY "Owners and friends read standings" ON public.league_standings FOR SELECT TO authenticated
USING (private.approved_member(pubkey) AND private.can_read_profile(pubkey));
GRANT SELECT (id,pubkey,name,stats_payload,updated_at,level,power_score,league_tier,is_gym_visible,gym_avatar_state),
      UPDATE (id,pubkey,name,stats_payload,updated_at,level,power_score,league_tier,is_gym_visible,gym_avatar_state,gym_id,gym_name)
ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.league_standings, public.friend_requests,
    public.user_blocks, public.community_routes, public.community_exercises TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.route_efforts TO authenticated;
-- All community reads also require the restrictive membership policy.
CREATE POLICY "Members community_routes read" ON public.community_routes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Members route_efforts read" ON public.route_efforts FOR SELECT TO authenticated USING (true);
CREATE POLICY "Members community_exercises read" ON public.community_exercises FOR SELECT TO authenticated USING (true);

-- Never publish raw profile or standings rows. In particular, DELETE events
-- cannot apply a per-viewer field projection. Clients poll masked standings.
DO $$
DECLARE
    tbl text;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        FOREACH tbl IN ARRAY ARRAY['profiles','league_standings','community_memberships'] LOOP
            IF EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime'
                       AND schemaname = 'public' AND tablename = tbl) THEN
                EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I', tbl);
            END IF;
        END LOOP;
        IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime'
                       AND schemaname = 'public' AND tablename = 'friend_requests') THEN
            ALTER PUBLICATION supabase_realtime ADD TABLE public.friend_requests;
        END IF;
    END IF;
END $$;

CREATE OR REPLACE FUNCTION private.visible_handle(viewer text, target text, visible boolean, handle text)
RETURNS text LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp AS $$
    SELECT CASE WHEN viewer = target OR visible IS TRUE
        OR private.are_friends(viewer, target)
        OR EXISTS (SELECT 1 FROM public.friend_requests WHERE lower(trim(sender_pubkey)) = target
                   AND lower(trim(receiver_pubkey)) = viewer AND status = 'pending')
        THEN coalesce(handle, 'Anonymous Lifter') ELSE 'Anonymous Lifter' END
$$;

DROP FUNCTION IF EXISTS public.get_masked_profiles(text);
CREATE OR REPLACE FUNCTION public.search_masked_profiles(
    p_self_pubkey text, p_search text DEFAULT NULL, p_gym_id text DEFAULT NULL,
    p_tier text DEFAULT NULL, p_limit integer DEFAULT 100, p_offset integer DEFAULT 0
)
RETURNS TABLE (pubkey text, name text, power_score integer, league_tier text, stats_payload jsonb,
    updated_at timestamptz, gym_id text, gym_name text, is_gym_visible boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    viewer text := lower(trim(p_self_pubkey));
    term text := lower(trim(coalesce(p_search, '')));
BEGIN
    IF NOT public.is_pubkey_owner(viewer) THEN RAISE EXCEPTION 'Forbidden'; END IF;
    IF NOT private.approved_member(viewer) THEN RAISE EXCEPTION 'Approval required'; END IF;
    RETURN QUERY
    WITH visible_profiles AS (
        SELECT p.pubkey, private.visible_handle(viewer, p.pubkey, p.is_gym_visible, p.name) AS handle,
            CASE WHEN coalesce(p.stats_payload->'currentMonth'->>'monthId',to_char(p.updated_at AT TIME ZONE 'UTC','YYYY-MM'))
                      = to_char(now() AT TIME ZONE 'UTC','YYYY-MM')
                 THEN least(250000, greatest(0,p.power_score)) ELSE 0 END AS score,
            p.league_tier, p.level, p.updated_at,
            CASE WHEN p.pubkey = viewer OR (me.is_gym_visible AND p.is_gym_visible AND me.gym_id = p.gym_id)
                 THEN p.gym_id::text END AS permitted_gym_id,
            CASE WHEN p.pubkey = viewer OR (me.is_gym_visible AND p.is_gym_visible AND me.gym_id = p.gym_id)
                 THEN p.gym_name::text END AS permitted_gym_name,
            p.is_gym_visible
        FROM public.profiles p JOIN public.profiles me ON me.pubkey = viewer
        WHERE (p.pubkey ~ '^00000000' OR private.approved_member(p.pubkey)) AND NOT private.pair_blocked(viewer,p.pubkey)
    )
    SELECT v.pubkey, v.handle, v.score, v.league_tier,
        jsonb_build_object('level',v.level,'powerScore',v.score,'monthlyPowerScore',v.score,'leagueTier',v.league_tier,
            'currentMonth',jsonb_build_object('monthId',to_char(now() AT TIME ZONE 'UTC','YYYY-MM'),'powerScore',v.score)),
        v.updated_at, v.permitted_gym_id, v.permitted_gym_name, v.is_gym_visible
    FROM visible_profiles v
    WHERE (term = '' OR v.pubkey = term OR (term !~ '^[0-9a-f]{64}$' AND strpos(lower(v.handle),term) > 0))
      AND (p_gym_id IS NULL OR v.permitted_gym_id = p_gym_id)
      AND (p_tier IS NULL OR lower(v.league_tier) = lower(p_tier))
    ORDER BY v.updated_at DESC NULLS LAST, v.pubkey
    LIMIT least(200,greatest(1,coalesce(p_limit,100))) OFFSET greatest(0,coalesce(p_offset,0));
END $$;

CREATE OR REPLACE FUNCTION public.get_masked_profiles(
    p_self_pubkey text, p_limit integer DEFAULT 100, p_offset integer DEFAULT 0
)
RETURNS TABLE (pubkey text, name text, power_score integer, league_tier text, stats_payload jsonb,
    updated_at timestamptz, gym_id text, gym_name text, is_gym_visible boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT * FROM public.search_masked_profiles(p_self_pubkey,NULL,NULL,NULL,p_limit,p_offset)
$$;

CREATE OR REPLACE FUNCTION public.get_masked_league_standings(
    p_self_pubkey text, p_month_id text, p_limit integer DEFAULT 100, p_offset integer DEFAULT 0
)
RETURNS TABLE (pubkey text, month_id text, user_name text, league_tier text, points integer,
    prev_month_points integer, species_icon text, rank_name text, logo_id text, updated_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    viewer text := lower(trim(p_self_pubkey));
BEGIN
    IF NOT public.is_pubkey_owner(viewer) THEN RAISE EXCEPTION 'Forbidden'; END IF;
    IF NOT private.approved_member(viewer) THEN RAISE EXCEPTION 'Approval required'; END IF;
    RETURN QUERY SELECT l.pubkey,l.month_id,private.visible_handle(viewer,p.pubkey,p.is_gym_visible,p.name),
        l.league_tier,l.points,l.prev_month_points,l.species_icon,l.rank_name,l.logo_id,l.updated_at
    FROM public.league_standings l JOIN public.profiles p ON p.pubkey = lower(l.pubkey)
    WHERE l.month_id = p_month_id AND private.approved_member(p.pubkey) AND NOT private.pair_blocked(viewer,p.pubkey)
    ORDER BY l.points DESC,l.pubkey
    LIMIT least(200,greatest(1,coalesce(p_limit,100))) OFFSET greatest(0,coalesce(p_offset,0));
END $$;
CREATE OR REPLACE FUNCTION private.has_social_records(pk text)
RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp AS $$
    SELECT EXISTS (SELECT 1 FROM public.profiles WHERE pubkey = pk)
        OR EXISTS (SELECT 1 FROM private.profile_credentials WHERE pubkey = pk)
        OR EXISTS (SELECT 1 FROM private.profile_auth_subjects WHERE pubkey = pk)
        OR EXISTS (SELECT 1 FROM public.league_standings WHERE lower(trim(pubkey)) = pk)
        OR EXISTS (SELECT 1 FROM public.community_routes WHERE lower(trim(creator_id)) = pk)
        OR EXISTS (SELECT 1 FROM public.route_efforts WHERE lower(trim(user_id)) = pk)
        OR EXISTS (SELECT 1 FROM public.friend_requests WHERE lower(trim(sender_pubkey)) = pk OR lower(trim(receiver_pubkey)) = pk)
        OR EXISTS (SELECT 1 FROM public.user_blocks WHERE lower(trim(blocker_pubkey)) = pk OR lower(trim(blocked_pubkey)) = pk)
        OR EXISTS (SELECT 1 FROM public.community_exercises e WHERE lower(trim(e.submitted_by)) = pk OR
            EXISTS (SELECT 1 FROM unnest(e.voters) v WHERE lower(trim(v)) = pk) OR
            EXISTS (SELECT 1 FROM jsonb_array_elements(e.voter_calibrations) c WHERE lower(trim(c->>'voter')) = pk))
$$;

CREATE OR REPLACE FUNCTION public.delete_my_cloud_account(p_pubkey text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    uid uuid := auth.uid();
    requested text := nullif(lower(trim(p_pubkey)), '');
    pk text;
    subjects uuid[];
BEGIN
    IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
    IF requested IS NOT NULL AND requested !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid account key'; END IF;

    -- The Auth row lock serializes deletion with registration and recovery.
    PERFORM 1 FROM auth.users WHERE id = uid FOR UPDATE;
    IF NOT FOUND THEN
        IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = uid)
           AND NOT EXISTS (SELECT 1 FROM private.profile_auth_subjects WHERE subject = uid)
           AND (requested IS NULL OR NOT private.has_social_records(requested)) THEN
            RETURN true;
        END IF;
        RAISE EXCEPTION 'Account deletion requires reconciliation';
    END IF;
    SELECT p.pubkey INTO pk FROM public.profiles p WHERE p.id = uid FOR UPDATE;
    IF pk IS NULL THEN
        SELECT p.pubkey INTO pk FROM public.profiles p
        WHERE p.pubkey = coalesce(requested, lower(trim(auth.jwt()->'user_metadata'->>'pubkey')))
          AND public.is_pubkey_owner(p.pubkey) FOR UPDATE;
    END IF;
    IF pk IS NOT NULL AND requested IS NOT NULL AND requested <> pk THEN RAISE EXCEPTION 'Forbidden'; END IF;
    IF pk IS NULL AND (private.has_social_records(coalesce(requested, lower(trim(auth.jwt()->'user_metadata'->>'pubkey'))))
        OR EXISTS (SELECT 1 FROM private.profile_auth_subjects WHERE subject = uid)) THEN
        RAISE EXCEPTION 'Cannot confirm account binding';
    END IF;

    SELECT array_append(coalesce(array_agg(subject), '{}'::uuid[]), uid) INTO subjects
    FROM private.profile_auth_subjects WHERE pubkey = pk;
    IF pk IS NOT NULL THEN
        DELETE FROM public.route_efforts WHERE lower(trim(user_id)) = pk;
        DELETE FROM public.community_routes WHERE lower(trim(creator_id)) = pk;
        DELETE FROM public.league_standings WHERE lower(trim(pubkey)) = pk;
        DELETE FROM public.friend_requests WHERE lower(trim(sender_pubkey)) = pk OR lower(trim(receiver_pubkey)) = pk;
        DELETE FROM public.user_blocks WHERE lower(trim(blocker_pubkey)) = pk OR lower(trim(blocked_pubkey)) = pk;
        DELETE FROM public.community_exercises WHERE lower(trim(submitted_by)) = pk AND status = 'pending';
        PERFORM set_config('app.jury_rpc','on',true);
        UPDATE public.community_exercises e SET
            submitted_by = CASE WHEN lower(trim(submitted_by)) = pk THEN 'anonymous' ELSE submitted_by END,
            voters = ARRAY(SELECT v FROM unnest(e.voters) v WHERE lower(trim(v)) <> pk),
            voter_calibrations = coalesce((
                SELECT jsonb_agg(CASE WHEN lower(trim(c->>'voter')) = pk THEN c - 'voter' ELSE c END ORDER BY n)
                FROM jsonb_array_elements(e.voter_calibrations) WITH ORDINALITY AS item(c,n)), '[]'::jsonb)
        WHERE lower(trim(submitted_by)) = pk OR EXISTS (SELECT 1 FROM unnest(e.voters) v WHERE lower(trim(v)) = pk)
           OR EXISTS (SELECT 1 FROM jsonb_array_elements(e.voter_calibrations) c WHERE lower(trim(c->>'voter')) = pk);
        DELETE FROM private.profile_credentials WHERE pubkey = pk;
        DELETE FROM private.profile_auth_subjects WHERE pubkey = pk;
        DELETE FROM public.profiles WHERE pubkey = pk;
    END IF;
    DELETE FROM auth.users WHERE id = ANY(subjects);
    IF EXISTS (SELECT 1 FROM auth.users WHERE id = ANY(subjects)) OR
       (pk IS NOT NULL AND private.has_social_records(pk)) THEN
        RAISE EXCEPTION 'Account deletion was incomplete';
    END IF;
    RETURN true;
END $$;

-- Only these exposed RPCs may invoke the private read and cleanup routines.
REVOKE ALL ON FUNCTION public.get_masked_profiles(text,integer,integer),
    public.search_masked_profiles(text,text,text,text,integer,integer),
    public.get_masked_league_standings(text,text,integer,integer),
    public.delete_my_cloud_account(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_masked_profiles(text,integer,integer),
    public.search_masked_profiles(text,text,text,text,integer,integer),
    public.get_masked_league_standings(text,text,integer,integer),
    public.delete_my_cloud_account(text) TO authenticated;
-- Trigger functions are internal. Supabase default privileges can include grants
-- to individual API roles in addition to PostgreSQL's grant to PUBLIC.
REVOKE ALL ON FUNCTION public.bind_profile_claim_secret(), public.sync_profile_rival_columns(),
    public.guard_league_standings_write(), public.enforce_friend_request_transitions(),
    public.guard_community_exercise_update(), public.guard_community_route_update(),
    public.guard_route_effort_insert() FROM PUBLIC, anon, authenticated;
DO $$
BEGIN
    IF has_schema_privilege('anon', 'private', 'USAGE') OR has_schema_privilege('authenticated', 'private', 'USAGE')
       OR has_any_column_privilege('anon', 'public.profiles', 'SELECT')
       OR has_any_column_privilege('anon', 'public.league_standings', 'SELECT')
       OR has_column_privilege('authenticated', 'public.profiles', 'claim_secret_hash', 'SELECT')
       OR has_table_privilege('authenticated', 'public.profiles', 'DELETE')
       OR EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relname IN ('profiles','friend_requests','league_standings',
               'user_blocks','community_routes','route_efforts','community_exercises')
             AND (NOT c.relrowsecurity OR has_table_privilege('anon', c.oid, 'TRUNCATE')
                  OR has_table_privilege('authenticated', c.oid, 'TRUNCATE'))) THEN
        RAISE EXCEPTION 'Reconcile inherited API role grants or row security before upgrading';
    END IF;
END $$;
NOTIFY pgrst, 'reload schema';
COMMIT;
