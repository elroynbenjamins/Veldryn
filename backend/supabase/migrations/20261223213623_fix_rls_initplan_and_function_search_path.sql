-- Already applied in production as version 20261223213623. This is the exact SQL recorded there
-- (supabase_migrations.schema_migrations), added so that the repository matches production.

-- 1. Fix auth_rls_initplan: wrap bare auth.uid() / auth.jwt() in (select ...) for all RLS policies
--    PostgreSQL decompiles (select auth.uid()) as ( SELECT auth.uid() AS uid) in pg_policies,
--    so we protect that form before replacing bare calls.
DO $$
DECLARE
  r RECORD;
  v_new_qual text;
  v_new_check text;
  v_alter text;
  v_changed boolean;
  v_count integer := 0;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE qual ~ 'auth\.(uid|jwt)\(\)' OR with_check ~ 'auth\.(uid|jwt)\(\)'
  LOOP
    v_new_qual := r.qual;
    v_new_check := r.with_check;
    v_changed := false;

    -- Fix qual
    IF v_new_qual IS NOT NULL AND v_new_qual ~ 'auth\.(uid|jwt)\(\)' THEN
      -- Protect already-wrapped forms (PostgreSQL decompiled format)
      v_new_qual := replace(v_new_qual, '( SELECT auth.uid() AS uid)', '__WRAPPED_UID__');
      v_new_qual := replace(v_new_qual, '( SELECT auth.jwt() AS jwt)', '__WRAPPED_JWT__');
      -- Wrap bare calls
      v_new_qual := replace(v_new_qual, 'auth.uid()', '(select auth.uid())');
      v_new_qual := replace(v_new_qual, 'auth.jwt()', '(select auth.jwt())');
      -- Restore protected forms (now consistently using lowercase select)
      v_new_qual := replace(v_new_qual, '__WRAPPED_UID__', '(select auth.uid())');
      v_new_qual := replace(v_new_qual, '__WRAPPED_JWT__', '(select auth.jwt())');

      IF v_new_qual IS DISTINCT FROM r.qual THEN
        v_changed := true;
      END IF;
    END IF;

    -- Fix with_check
    IF v_new_check IS NOT NULL AND v_new_check ~ 'auth\.(uid|jwt)\(\)' THEN
      v_new_check := replace(v_new_check, '( SELECT auth.uid() AS uid)', '__WRAPPED_UID__');
      v_new_check := replace(v_new_check, '( SELECT auth.jwt() AS jwt)', '__WRAPPED_JWT__');
      v_new_check := replace(v_new_check, 'auth.uid()', '(select auth.uid())');
      v_new_check := replace(v_new_check, 'auth.jwt()', '(select auth.jwt())');
      v_new_check := replace(v_new_check, '__WRAPPED_UID__', '(select auth.uid())');
      v_new_check := replace(v_new_check, '__WRAPPED_JWT__', '(select auth.jwt())');

      IF v_new_check IS DISTINCT FROM r.with_check THEN
        v_changed := true;
      END IF;
    END IF;

    IF NOT v_changed THEN
      CONTINUE;
    END IF;

    -- Build and execute ALTER POLICY
    v_alter := format('ALTER POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
    IF v_new_qual IS NOT NULL AND v_new_qual IS DISTINCT FROM r.qual THEN
      v_alter := v_alter || ' USING (' || v_new_qual || ')';
    END IF;
    IF v_new_check IS NOT NULL AND v_new_check IS DISTINCT FROM r.with_check THEN
      v_alter := v_alter || ' WITH CHECK (' || v_new_check || ')';
    END IF;

    EXECUTE v_alter;
    v_count := v_count + 1;
  END LOOP;

  RAISE NOTICE 'Fixed % RLS policies', v_count;
END;
$$;

-- 2. Fix function_search_path_mutable: set search_path on the 4 legacy gem exchange functions
ALTER FUNCTION private.legacy_gem_exchange_ids_v1(jsonb) SET search_path = '';
ALTER FUNCTION private.legacy_gem_exchange_map_v1(text) SET search_path = '';
ALTER FUNCTION private.legacy_gem_exchange_stacks_v1(jsonb) SET search_path = '';
ALTER FUNCTION private.legacy_gem_exchange_state_v1(jsonb) SET search_path = '';
