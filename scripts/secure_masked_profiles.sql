-- Superseded by scripts/harden_security_prelaunch.sql, which includes this
-- schema and migrates legacy credentials before touching any profile rows.
-- Keeping this file entry point prevents old deployment lists from restoring
-- superseded policies. Run the authoritative migration once for the full list.
DO $$
BEGIN
    RAISE NOTICE 'Run scripts/harden_security_prelaunch.sql to install or upgrade the complete schema.';
END $$;
