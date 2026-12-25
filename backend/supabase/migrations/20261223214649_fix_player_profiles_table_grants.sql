-- Already applied in production as version 20261223214649. This is the exact SQL recorded there
-- (supabase_migrations.schema_migrations), added so that the repository matches production.

-- service_role needs DML grants even with bypassrls (RLS bypass != table grant)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.player_profiles TO service_role;

-- anon needs SELECT for the "public profile previews" policy (qual = true)
GRANT SELECT ON public.player_profiles TO anon;

-- Check if player_profile_extensions has the same issue and fix it too
GRANT SELECT, INSERT, UPDATE, DELETE ON public.player_profile_extensions TO service_role;
GRANT SELECT ON public.player_profile_extensions TO anon;
