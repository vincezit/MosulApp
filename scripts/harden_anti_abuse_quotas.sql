-- StrengthOpti Anti-Abuse, Storage-Exhaustion & Rate-Quota Hardening Patch
-- Run in one Supabase SQL Editor session AFTER scripts/harden_security_prelaunch.sql.
-- Safe and idempotent to re-run. Closes oversized column payload vectors and
-- enforces server-side per-account write quotas & rolling hourly rate limits.

BEGIN;
SET LOCAL search_path = pg_catalog, public, extensions;

-- ==============================================================================
-- 1. STRICT COLUMN BYTE & CHARACTER BOUNDS ACROSS ALL PUBLIC TABLES
-- ==============================================================================
DO $$
BEGIN
    -- Profiles: cap gym_avatar_state (8 KB, matching client cleanGymSnapshot),
    -- gym_id, gym_name, and name so a single row cannot bloat storage or responses.
    ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS chk_profiles_avatar_size;
    ALTER TABLE public.profiles ADD CONSTRAINT chk_profiles_avatar_size
        CHECK (gym_avatar_state IS NULL OR octet_length(gym_avatar_state::text) <= 8192) NOT VALID;

    ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS chk_profiles_gym_fields_len;
    ALTER TABLE public.profiles ADD CONSTRAINT chk_profiles_gym_fields_len
        CHECK (
            (name IS NULL OR char_length(name) <= 40)
            AND (gym_id IS NULL OR char_length(gym_id) <= 120)
            AND (gym_name IS NULL OR char_length(gym_name) <= 120)
        ) NOT VALID;

    -- League standings: cap user_name, species_icon, rank_name, and logo_id
    ALTER TABLE public.league_standings DROP CONSTRAINT IF EXISTS chk_league_standings_text_len;
    ALTER TABLE public.league_standings ADD CONSTRAINT chk_league_standings_text_len
        CHECK (
            char_length(user_name) <= 40
            AND (species_icon IS NULL OR char_length(species_icon) <= 32)
            AND (rank_name IS NULL OR char_length(rank_name) <= 64)
            AND (logo_id IS NULL OR logo_id ~ '^\d{0,3}$')
        ) NOT VALID;

    -- Friend requests: cap sender_name and enforce 64-hex pubkeys
    ALTER TABLE public.friend_requests DROP CONSTRAINT IF EXISTS chk_friend_requests_fields;
    ALTER TABLE public.friend_requests ADD CONSTRAINT chk_friend_requests_fields
        CHECK (
            (sender_name IS NULL OR char_length(sender_name) <= 40)
            AND lower(trim(sender_pubkey)) ~ '^[0-9a-f]{64}$'
            AND lower(trim(receiver_pubkey)) ~ '^[0-9a-f]{64}$'
            AND status IN ('pending', 'accepted', 'declined')
        ) NOT VALID;

    -- Community routes & efforts: cap city length and enforce 64-hex ownership IDs
    ALTER TABLE public.community_routes DROP CONSTRAINT IF EXISTS chk_routes_city_and_creator;
    ALTER TABLE public.community_routes ADD CONSTRAINT chk_routes_city_and_creator
        CHECK (
            (city IS NULL OR char_length(city) <= 100)
            AND lower(trim(creator_id)) ~ '^[0-9a-f]{64}$'
        ) NOT VALID;

    ALTER TABLE public.route_efforts DROP CONSTRAINT IF EXISTS chk_efforts_user_hex;
    ALTER TABLE public.route_efforts ADD CONSTRAINT chk_efforts_user_hex
        CHECK (lower(trim(user_id)) ~ '^[0-9a-f]{64}$') NOT VALID;

    -- Community exercises: cap id, category, equipment, and voters array cardinality
    ALTER TABLE public.community_exercises DROP CONSTRAINT IF EXISTS chk_comm_ex_field_bounds;
    ALTER TABLE public.community_exercises ADD CONSTRAINT chk_comm_ex_field_bounds
        CHECK (
            char_length(id) BETWEEN 2 AND 128
            AND char_length(category) BETWEEN 1 AND 40
            AND char_length(equipment) BETWEEN 1 AND 40
            AND cardinality(voters) <= 200
        ) NOT VALID;
END $$;

-- Sanitize text fields automatically in triggers so control/HTML chars never persist
CREATE OR REPLACE FUNCTION public.sanitize_social_text_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
    CASE TG_TABLE_NAME
        WHEN 'profiles' THEN
            IF NEW.gym_id IS NOT NULL THEN
                NEW.gym_id := left(regexp_replace(NEW.gym_id, E'[\\r\\n\\t<>]', '', 'g'), 120);
            END IF;
            IF NEW.gym_name IS NOT NULL THEN
                NEW.gym_name := left(regexp_replace(NEW.gym_name, E'[\\r\\n\\t<>]', '', 'g'), 120);
            END IF;
            IF NEW.gym_avatar_state IS NOT NULL AND octet_length(NEW.gym_avatar_state::text) > 8192 THEN
                RAISE EXCEPTION 'gym_avatar_state exceeds 8KB limit';
            END IF;
        WHEN 'league_standings' THEN
            IF NEW.species_icon IS NOT NULL THEN
                NEW.species_icon := left(regexp_replace(NEW.species_icon, E'[\\r\\n\\t<>]', '', 'g'), 32);
            END IF;
            IF NEW.rank_name IS NOT NULL THEN
                NEW.rank_name := left(regexp_replace(NEW.rank_name, E'[\\r\\n\\t<>]', '', 'g'), 64);
            END IF;
        WHEN 'friend_requests' THEN
            IF NEW.sender_name IS NOT NULL THEN
                NEW.sender_name := left(regexp_replace(NEW.sender_name, E'[\\r\\n\\t<>]', '', 'g'), 40);
            END IF;
            NEW.updated_at := now();
        WHEN 'community_routes' THEN
            NEW.name := left(regexp_replace(coalesce(NEW.name, ''), E'[\\r\\n\\t<>]', '', 'g'), 120);
            IF NEW.city IS NOT NULL THEN
                NEW.city := left(regexp_replace(NEW.city, E'[\\r\\n\\t<>]', '', 'g'), 100);
            END IF;
        WHEN 'community_exercises' THEN
            NEW.name := left(regexp_replace(coalesce(NEW.name, ''), E'[\\r\\n\\t<>]', '', 'g'), 100);
            NEW.category := left(regexp_replace(coalesce(NEW.category, 'strength'), E'[\\r\\n\\t<>]', '', 'g'), 40);
            NEW.equipment := left(regexp_replace(coalesce(NEW.equipment, 'dumbbell'), E'[\\r\\n\\t<>]', '', 'g'), 40);
    END CASE;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sanitize_social_text_fields() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
    rel text;
BEGIN
    FOREACH rel IN ARRAY ARRAY['profiles', 'league_standings', 'friend_requests', 'community_routes', 'community_exercises'] LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_sanitize_social_text ON public.%I', rel);
        EXECUTE format('CREATE TRIGGER trg_sanitize_social_text BEFORE INSERT OR UPDATE ON public.%I
                        FOR EACH ROW EXECUTE FUNCTION public.sanitize_social_text_fields()', rel);
    END LOOP;
END $$;

-- ==============================================================================
-- 2. SERVER-SIDE PER-ACCOUNT WRITE QUOTAS & ROLLING RATE LIMITS
-- ==============================================================================
CREATE OR REPLACE FUNCTION private.enforce_social_write_quotas()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
    pk text;
    recent_count integer;
    total_count integer;
    pending_count integer;
    per_route_count integer;
BEGIN
    -- Administrative / migration sessions without auth.uid() are unrestricted
    IF auth.uid() IS NULL THEN
        RETURN NEW;
    END IF;

    CASE TG_TABLE_NAME
        WHEN 'community_routes' THEN
            pk := lower(trim(NEW.creator_id));
            SELECT count(*) FILTER (WHERE created_at > now() - interval '1 hour'),
                   count(*)
              INTO recent_count, total_count
              FROM public.community_routes
             WHERE lower(trim(creator_id)) = pk;

            IF recent_count >= 10 THEN
                RAISE EXCEPTION 'Rate limit exceeded: max 10 routes published per hour';
            END IF;
            IF total_count >= 100 THEN
                RAISE EXCEPTION 'Account quota exceeded: max 100 published routes';
            END IF;

        WHEN 'route_efforts' THEN
            pk := lower(trim(NEW.user_id));
            SELECT count(*) FILTER (WHERE completed_at > now() - interval '1 hour'),
                   count(*) FILTER (WHERE route_id = NEW.route_id),
                   count(*)
              INTO recent_count, per_route_count, total_count
              FROM public.route_efforts
             WHERE lower(trim(user_id)) = pk;

            IF recent_count >= 15 THEN
                RAISE EXCEPTION 'Rate limit exceeded: max 15 route efforts per hour';
            END IF;
            IF per_route_count >= 30 THEN
                RAISE EXCEPTION 'Quota exceeded: max 30 logged efforts per route';
            END IF;
            IF total_count >= 1000 THEN
                RAISE EXCEPTION 'Account quota exceeded: max 1000 route efforts';
            END IF;

        WHEN 'community_exercises' THEN
            pk := lower(trim(NEW.submitted_by));
            SELECT count(*) FILTER (WHERE created_at > now() - interval '1 hour'),
                   count(*) FILTER (WHERE status = 'pending'),
                   count(*)
              INTO recent_count, pending_count, total_count
              FROM public.community_exercises
             WHERE lower(trim(submitted_by)) = pk;

            IF recent_count >= 5 THEN
                RAISE EXCEPTION 'Rate limit exceeded: max 5 exercise submissions per hour';
            END IF;
            IF pending_count >= 5 THEN
                RAISE EXCEPTION 'Quota exceeded: max 5 pending exercise proposals at once';
            END IF;
            IF total_count >= 50 THEN
                RAISE EXCEPTION 'Account quota exceeded: max 50 exercise submissions';
            END IF;

        WHEN 'friend_requests' THEN
            pk := lower(trim(NEW.sender_pubkey));
            SELECT count(*) FILTER (WHERE created_at > now() - interval '1 hour'),
                   count(*) FILTER (WHERE status = 'pending'),
                   count(*)
              INTO recent_count, pending_count, total_count
              FROM public.friend_requests
             WHERE lower(trim(sender_pubkey)) = pk;

            IF recent_count >= 20 THEN
                RAISE EXCEPTION 'Rate limit exceeded: max 20 friend requests per hour';
            END IF;
            IF pending_count >= 30 THEN
                RAISE EXCEPTION 'Quota exceeded: max 30 pending outgoing friend requests';
            END IF;
            IF total_count >= 300 THEN
                RAISE EXCEPTION 'Account quota exceeded: max 300 outgoing friend requests';
            END IF;

        WHEN 'user_blocks' THEN
            pk := lower(trim(NEW.blocker_pubkey));
            SELECT count(*) INTO total_count
              FROM public.user_blocks
             WHERE lower(trim(blocker_pubkey)) = pk;

            IF total_count >= 300 THEN
                RAISE EXCEPTION 'Account quota exceeded: max 300 blocked accounts';
            END IF;
    END CASE;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.enforce_social_write_quotas() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
    rel text;
BEGIN
    FOREACH rel IN ARRAY ARRAY['community_routes', 'route_efforts', 'community_exercises', 'friend_requests', 'user_blocks'] LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_enforce_social_write_quotas ON public.%I', rel);
        EXECUTE format('CREATE TRIGGER trg_enforce_social_write_quotas BEFORE INSERT ON public.%I
                        FOR EACH ROW EXECUTE FUNCTION private.enforce_social_write_quotas()', rel);
    END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
COMMIT;

