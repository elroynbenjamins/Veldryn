-- Already applied in production as version 20261223213857. This is the exact SQL recorded there
-- (supabase_migrations.schema_migrations), added so that the repository matches production.

-- Restrict RLS policies that check auth.uid()/auth.jwt() from role "public" (all roles)
-- to "authenticated" only. Policies that are genuinely public (no auth check) are left alone.
-- The cron schema policies are system-managed and left alone.
DO $$
DECLARE
  r RECORD;
  v_alter text;
  v_count integer := 0;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE roles @> '{public}'
      AND schemaname <> 'cron'
      AND (
        coalesce(qual,'') ~ 'auth\.(uid|jwt)\('
        OR coalesce(with_check,'') ~ 'auth\.(uid|jwt)\('
      )
  LOOP
    v_alter := format(
      'ALTER POLICY %I ON %I.%I TO authenticated',
      r.policyname, r.schemaname, r.tablename
    );
    EXECUTE v_alter;
    v_count := v_count + 1;
  END LOOP;

  RAISE NOTICE 'Restricted % policies from public to authenticated', v_count;
END;
$$;
