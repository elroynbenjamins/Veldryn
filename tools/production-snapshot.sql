-- Read-only description of the production database code: no rows, no player data.
-- Run it in the Supabase SQL editor (or any read-only connection) and save the single
-- result cell as json for tools/check-production-drift.mjs --export <file>.
select jsonb_build_object(
 'functions',(select jsonb_object_agg(k,v order by k) from (
   select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' as k,
    concat_ws(' ',md5(regexp_replace(p.prosrc,'\s+','','g')),case when p.prosecdef then 'definer' else 'invoker' end,
     coalesce((select 'path='||nullif(regexp_replace(substr(c,13),'["\s]','','g'),'') from unnest(p.proconfig) c where c like 'search_path=%'),'path='),
     'exec='||coalesce((select string_agg(distinct case when a.grantee=0 then 'PUBLIC' else a.grantee::regrole::text end,',' order by case when a.grantee=0 then 'PUBLIC' else a.grantee::regrole::text end)
      from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.privilege_type='EXECUTE' and a.grantee<>p.proowner),'')) as v
   from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname in ('public','private') and p.prokind='f'
    and not exists(select 1 from pg_depend d where d.objid=p.oid and d.classid='pg_proc'::regclass and d.deptype='e')) f),
 'policies',(select coalesce(jsonb_object_agg(schemaname||'.'||tablename||' '||policyname,
    md5(concat_ws('|',permissive,array_to_string(roles,','),cmd,regexp_replace(coalesce(qual,''),'\s+','','g'),regexp_replace(coalesce(with_check,''),'\s+','','g')))),'{}')
   from pg_policies where schemaname in ('public','private')),
 'triggers',(select coalesce(jsonb_object_agg(t.tgrelid::regclass::text||' '||t.tgname,md5(regexp_replace(pg_get_triggerdef(t.oid),'\s+','','g'))||case when t.tgenabled='D' then ' disabled' else '' end),'{}')
   from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where not t.tgisinternal and n.nspname in ('public','private')),
 'tables_without_rls',(select coalesce(jsonb_agg(c.oid::regclass::text order by c.oid::regclass::text),'[]') from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relkind in ('r','p') and not c.relrowsecurity),
 'migrations',(select jsonb_agg(version||' '||coalesce(name,'') order by version) from supabase_migrations.schema_migrations)
) as snapshot;
