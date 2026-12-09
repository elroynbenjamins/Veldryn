do $$ begin if (select released from public.scouting_runtime_config_v1 where singleton) is distinct from false or (select phase from private.scouting_hosted_cutover_v1 where singleton) is distinct from 'legacy' or exists(select 1 from private.scouting_hosted_qa_scope_v1) then raise exception 'SCOUTING_QA_PHASE_PREFLIGHT_CHANGED';end if;end $$;
-- Staging QA only. Keep global legacy routing and runtime release disabled.
alter table private.scouting_hosted_qa_scope_v1 add column phase text not null default 'legacy' check(phase in ('legacy','drain','scouting'));
grant select on private.scouting_hosted_qa_scope_v1 to service_role;
-- Do not infer the QA phase from the client or session role.
create or replace function private.scouting_effective_phase_v1(p_account_id uuid)
returns text language sql stable security invoker set search_path=pg_catalog
as $$ select case when g.phase='legacy' and not r.released then coalesce(q.phase,g.phase) else g.phase end
 from private.scouting_hosted_cutover_v1 g cross join public.scouting_runtime_config_v1 r
 left join private.scouting_hosted_qa_scope_v1 q on q.singleton and q.account_id=p_account_id
 where g.singleton and r.singleton $$;
revoke all on function private.scouting_effective_phase_v1(uuid) from public,anon,authenticated;
grant execute on function private.scouting_effective_phase_v1(uuid) to service_role,veldryn_scouting_hosted_qa;
create or replace function public.scouting_cutover_phase_server_v1(p_account_id uuid)
returns text language sql stable security invoker set search_path=pg_catalog
as $$ select private.scouting_effective_phase_v1(p_account_id) $$;
revoke all on function public.scouting_cutover_phase_server_v1(uuid) from public,anon,authenticated;
grant execute on function public.scouting_cutover_phase_server_v1(uuid) to service_role;
CREATE OR REPLACE FUNCTION private.scouting_save_custody_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
begin
 if not coalesce((select released from public.scouting_runtime_config_v1 where singleton),false) and coalesce(private.scouting_effective_phase_v1(new.account_id),'legacy')<>'scouting' then return new;end if;
 if exists(select 1 from public.scouting_assignments_v1 a where a.account_id=new.account_id and a.status in ('active','completed') and not exists(select 1 from jsonb_array_elements(jsonb_build_array(new.state)||coalesce(new.state->'otherCharacters','[]')) x where x#>>'{character,id}'=a.character_id::text)) then
  raise exception 'SCOUTING_CHARACTER_RESERVED';
 end if;
 if exists(select 1 from unnest(private.scouting_reserved_ids_v1(new.account_id)) id
  where not coalesce(new.state#>'{account,unlockedCombatCompanionIds}' ? id,false)) then
  raise exception 'SCOUTING_COMPANION_OWNERSHIP_RESERVED';
 end if;
 if private.scouting_saved_busy_ids_v1(new.state)&&private.scouting_reserved_ids_v1(new.account_id) then
  raise exception 'SCOUTING_COMPANION_RESERVED';
 end if;
 return new;
end $function$;
CREATE OR REPLACE FUNCTION private.scouting_legacy_dispatch_guard_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
declare v_phase text; v_prior jsonb:='{}';
begin
 perform pg_advisory_xact_lock_shared(hashtextextended('scouting-hosted-cutover-v1',0));
 select private.scouting_effective_phase_v1(new.account_id) into strict v_phase;
 if v_phase is null then raise exception 'SCOUTING_CUTOVER_INVALID';end if;
 if tg_op='UPDATE' then v_prior:=old.state;end if;
 perform private.scouting_assert_legacy_drain_v1(v_prior,new.state,v_phase);
 return new;
end $function$;
