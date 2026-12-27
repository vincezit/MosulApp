-- ==============================================================================
-- StrengthOpti: Globally Populated Server-Side Lifter Profiles
-- Run this script in the Supabase Dashboard -> SQL Editor
--
-- Features:
-- 1. Drops 'profiles_id_fkey' constraint so system rivals can live in 'profiles'
--    without requiring fake human auth accounts in auth.users.
-- 2. Seeds realistic, calibrated monthly training scores (realistic volume scale).
-- 3. Uses deterministic UUIDs with ON CONFLICT (id) DO UPDATE.
-- ==============================================================================

-- 1. Ensure profiles table has proper columns
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'profiles' AND column_name = 'stats_payload') THEN
        ALTER TABLE profiles ADD COLUMN stats_payload JSONB;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'profiles' AND column_name = 'pubkey') THEN
        ALTER TABLE profiles ADD COLUMN pubkey TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'profiles' AND column_name = 'is_gym_visible') THEN
        ALTER TABLE profiles ADD COLUMN is_gym_visible BOOLEAN DEFAULT false;
    END IF;
END $$;

-- 2. Drop the foreign key constraint to auth.users if it exists
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;

-- 3. Insert or Update Lifters across all Competitive Leagues with realistic training volume
INSERT INTO profiles (id, pubkey, name, is_gym_visible, stats_payload)
VALUES
  -- --- BRONZE LEAGUE (Target ~25k - 62k / month) ---
  (
    '00000000-0000-0000-0000-000000000001',
    '0000000000000000000000000000000000000000000000000000000000000001',
    'VikingLifter',
    true,
    '{"name":"VikingLifter","level":14,"leagueTier":"Bronze","prestigeName":"Bronze","monthlyPowerScore":10500,"powerScore":10500,"species":"Beetle","speciesIcon":"🪲","rankName":"Armored Beetle","logoId":18,"currentMonth":{"monthId":"2026-09","powerScore":10500}}'::jsonb
  ),
  (
    '00000000-0000-0000-0000-000000000002',
    '0000000000000000000000000000000000000000000000000000000000000002',
    'KettlebellKai',
    true,
    '{"name":"KettlebellKai","level":19,"leagueTier":"Bronze","prestigeName":"Bronze","monthlyPowerScore":12850,"powerScore":12850,"species":"Scorpion","speciesIcon":"🦂","rankName":"Venomous Scorpion","logoId":28,"currentMonth":{"monthId":"2026-09","powerScore":12850}}'::jsonb
  ),
  (
    '00000000-0000-0000-0000-000000000003',
    '0000000000000000000000000000000000000000000000000000000000000003',
    'BenchBrah',
    true,
    '{"name":"BenchBrah","level":8,"leagueTier":"Bronze","prestigeName":"Bronze","monthlyPowerScore":6860,"powerScore":6860,"species":"Bacteria","speciesIcon":"🧫","rankName":"Resistant Bacteria","logoId":9,"currentMonth":{"monthId":"2026-09","powerScore":6860}}'::jsonb
  ),
  (
    '00000000-0000-0000-0000-000000000004',
    '0000000000000000000000000000000000000000000000000000000000000004',
    'LiftLog_Sam',
    true,
    '{"name":"LiftLog_Sam","level":24,"leagueTier":"Bronze","prestigeName":"Bronze","monthlyPowerScore":15200,"powerScore":15200,"species":"Mouse","speciesIcon":"🐭","rankName":"Survivor Mouse","logoId":34,"currentMonth":{"monthId":"2026-09","powerScore":15200}}'::jsonb
  ),
  (
    '00000000-0000-0000-0000-000000000005',
    '0000000000000000000000000000000000000000000000000000000000000005',
    'IronRookie',
    true,
    '{"name":"IronRookie","level":4,"leagueTier":"Bronze","prestigeName":"Bronze","monthlyPowerScore":4350,"powerScore":4350,"species":"Virus","speciesIcon":"🦠","rankName":"Common Cold Virus","logoId":3,"currentMonth":{"monthId":"2026-09","powerScore":4350}}'::jsonb
  ),

  -- --- SILVER LEAGUE (Target ~65k - 112k / month) ---
  (
    '00000000-0000-0000-0000-000000000006',
    '0000000000000000000000000000000000000000000000000000000000000006',
    'ApexPredator',
    true,
    '{"name":"ApexPredator","level":42,"leagueTier":"Silver","prestigeName":"Silver","monthlyPowerScore":17290,"powerScore":17290,"species":"Wolf","speciesIcon":"🐺","rankName":"Pack Wolf","logoId":87,"currentMonth":{"monthId":"2026-09","powerScore":17290}}'::jsonb
  ),
  (
    '00000000-0000-0000-0000-000000000007',
    '0000000000000000000000000000000000000000000000000000000000000007',
    'GripReaper',
    true,
    '{"name":"GripReaper","level":48,"leagueTier":"Silver","prestigeName":"Silver","monthlyPowerScore":20120,"powerScore":20120,"species":"Hawk","speciesIcon":"🦅","rankName":"Hunting Hawk","logoId":77,"currentMonth":{"monthId":"2026-09","powerScore":20120}}'::jsonb
  ),
  (
    '00000000-0000-0000-0000-000000000008',
    '0000000000000000000000000000000000000000000000000000000000000008',
    'DeadliftDan',
    true,
    '{"name":"DeadliftDan","level":54,"leagueTier":"Silver","prestigeName":"Silver","monthlyPowerScore":22850,"powerScore":22850,"species":"Polar Bear","speciesIcon":"🐻‍❄️","rankName":"Ice Stalker","logoId":102,"currentMonth":{"monthId":"2026-09","powerScore":22850}}'::jsonb
  ),
  (
    '00000000-0000-0000-0000-000000000009',
    '0000000000000000000000000000000000000000000000000000000000000009',
    'IronValhalla',
    true,
    '{"name":"IronValhalla","level":38,"leagueTier":"Silver","prestigeName":"Silver","monthlyPowerScore":13550,"powerScore":13550,"species":"Trout","speciesIcon":"🐟","rankName":"River Trout","logoId":62,"currentMonth":{"monthId":"2026-09","powerScore":13550}}'::jsonb
  ),
  (
    '00000000-0000-0000-0000-000000000010',
    '0000000000000000000000000000000000000000000000000000000000000010',
    'SavageSquatter',
    true,
    '{"name":"SavageSquatter","level":60,"leagueTier":"Silver","prestigeName":"Silver","monthlyPowerScore":27440,"powerScore":27440,"species":"Orca","speciesIcon":"🐋","rankName":"Coordinated Hunter","logoId":112,"currentMonth":{"monthId":"2026-09","powerScore":27440}}'::jsonb
  ),

  -- --- GOLD LEAGUE (Target ~120k - 175k / month) ---
  (
    '00000000-0000-0000-0000-000000000011',
    '0000000000000000000000000000000000000000000000000000000000000011',
    'TitanForge',
    true,
    '{"name":"TitanForge","level":76,"leagueTier":"Gold","prestigeName":"Gold","monthlyPowerScore":35200,"powerScore":35200,"species":"Gorilla","speciesIcon":"🦍","rankName":"Dominant Silverback","logoId":128,"currentMonth":{"monthId":"2026-09","powerScore":35200}}'::jsonb
  ),
  (
    '00000000-0000-0000-0000-000000000012',
    '0000000000000000000000000000000000000000000000000000000000000012',
    'ColossusX',
    true,
    '{"name":"ColossusX","level":84,"leagueTier":"Gold","prestigeName":"Gold","monthlyPowerScore":42500,"powerScore":42500,"species":"Rhino","speciesIcon":"🦏","rankName":"Battle Rhino","logoId":138,"currentMonth":{"monthId":"2026-09","powerScore":42500}}'::jsonb
  ),
  (
    '00000000-0000-0000-0000-000000000013',
    '0000000000000000000000000000000000000000000000000000000000000013',
    'ShieldBearer',
    true,
    '{"name":"ShieldBearer","level":72,"leagueTier":"Gold","prestigeName":"Gold","monthlyPowerScore":29100,"powerScore":29100,"species":"Boar","speciesIcon":"🐗","rankName":"Battle Boar","logoId":118,"currentMonth":{"monthId":"2026-09","powerScore":29100}}'::jsonb
  ),

  -- --- PLATINUM LEAGUE (Target ~195k - 240k / month) ---
  (
    '00000000-0000-0000-0000-000000000014',
    '0000000000000000000000000000000000000000000000000000000000000014',
    'ValkyrieStrength',
    true,
    '{"name":"ValkyrieStrength","level":112,"leagueTier":"Platinum","prestigeName":"Platinum","monthlyPowerScore":51200,"powerScore":51200,"species":"Spartan","speciesIcon":"🛡️","rankName":"Spartan Elite","logoId":149,"currentMonth":{"monthId":"2026-09","powerScore":51200}}'::jsonb
  ),
  (
    '00000000-0000-0000-0000-000000000015',
    '0000000000000000000000000000000000000000000000000000000000000015',
    'HighWarlord',
    true,
    '{"name":"HighWarlord","level":120,"leagueTier":"Platinum","prestigeName":"Platinum","monthlyPowerScore":60000,"powerScore":60000,"species":"Knight","speciesIcon":"🏰","rankName":"High Knight","logoId":154,"currentMonth":{"monthId":"2026-09","powerScore":60000}}'::jsonb
  ),

  -- --- DIAMOND LEAGUE (Target ~300k+ / month) ---
  (
    '00000000-0000-0000-0000-000000000016',
    '0000000000000000000000000000000000000000000000000000000000000016',
    'OlympusPrime',
    true,
    '{"name":"OlympusPrime","level":165,"leagueTier":"Diamond","prestigeName":"Radiant","monthlyPowerScore":84000,"powerScore":84000,"species":"God","speciesIcon":"☀️","rankName":"Overlord","logoId":179,"currentMonth":{"monthId":"2026-09","powerScore":84000}}'::jsonb
  )
ON CONFLICT (id) DO UPDATE 
SET 
  pubkey = EXCLUDED.pubkey,
  name = EXCLUDED.name,
  is_gym_visible = EXCLUDED.is_gym_visible,
  stats_payload = EXCLUDED.stats_payload;

-- 4. Output results to verify
SELECT id, pubkey, name, stats_payload->>'leagueTier' AS league, stats_payload->>'monthlyPowerScore' AS score 
FROM profiles 
WHERE id::text LIKE '00000000-0000-0000-0000-0000000000%';
