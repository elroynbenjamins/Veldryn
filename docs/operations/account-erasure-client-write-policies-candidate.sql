-- REVIEW ONLY: requires gameplay guard and managed Auth bridge.
-- Restrictive policies preserve existing permissive ownership requirements.
-- Complete writer/lock-order and client compatibility review remains required.
create function private.erasure_client_write_allowed_candidate(a uuid)
returns boolean language plpgsql volatile security definer set search_path='' as $$
declare s text; sid uuid;
begin
 if a is null or auth.uid() is distinct from a then return false;end if;
 s:=auth.jwt()->>'session_id';
 if s is null or s !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then return false;end if;
 sid:=s::uuid;
 begin
  perform private.assert_account_write_open_candidate(a);
 exception when raise_exception then
  if sqlerrm in ('ACCOUNT_REQUIRED','ACCOUNT_WRITE_FENCED') then return false;end if;
  raise;
 end;
 return private.apple_auth_lock_session_candidate(a,sid);
end $$;
revoke all on function private.erasure_client_write_allowed_candidate(uuid) from public,anon,authenticated,service_role;
grant execute on function private.erasure_client_write_allowed_candidate(uuid) to authenticated,anon;
do $policies$
declare n text; actual text[];
expected text[]:=array['account_catalog_preferences','account_game_guide_state','account_settings','character_saved_loadout_presets','characters','chat_messages','dungeon_push_devices_v1','guild_applications','player_name_styles_v1','player_profiles'];
begin
 select coalesce(array_agg(distinct c.relname::text order by c.relname::text),'{}'::text[]) into actual
 from pg_catalog.pg_class c join pg_catalog.pg_namespace ns on ns.oid=c.relnamespace
 join pg_catalog.pg_policy p on p.polrelid=c.oid
 where ns.nspname='public' and c.relkind in ('r','p') and p.polcmd in ('a','w','d','*')
 and (0=any(p.polroles) or exists(select 1 from unnest(p.polroles) z where pg_has_role('authenticated',z,'member') or pg_has_role('anon',z,'member')));
 if actual is distinct from expected then raise exception 'ERASURE_CLIENT_POLICY_SCHEMA_DRIFT';end if;
 foreach n in array expected loop
  if not exists(select 1 from pg_catalog.pg_class c join pg_catalog.pg_attribute a on a.attrelid=c.oid where c.oid=to_regclass('public.'||n) and c.relrowsecurity and a.attname='account_id' and a.atttypid='uuid'::regtype and not a.attisdropped) then raise exception 'ERASURE_CLIENT_OWNERSHIP_SCHEMA_DRIFT';end if;
  execute format('create policy erasure_client_insert_candidate on public.%I as restrictive for insert to authenticated,anon with check (private.erasure_client_write_allowed_candidate(account_id))',n);
  execute format('create policy erasure_client_update_candidate on public.%I as restrictive for update to authenticated,anon using (private.erasure_client_write_allowed_candidate(account_id)) with check (private.erasure_client_write_allowed_candidate(account_id))',n);
  execute format('create policy erasure_client_delete_candidate on public.%I as restrictive for delete to authenticated,anon using (private.erasure_client_write_allowed_candidate(account_id))',n);
 end loop;
end $policies$;
