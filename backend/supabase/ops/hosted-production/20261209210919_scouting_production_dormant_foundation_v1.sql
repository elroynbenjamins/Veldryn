-- Production-only dormant foundation. Global legacy phase and released=false remain unchanged.
set local lock_timeout='3s';
set local statement_timeout='30s';
do $$ begin if (select released from public.scouting_runtime_config_v1 where singleton) is distinct from false or exists(select 1 from public.scouting_assignments_v1) or to_regclass('private.scouting_hosted_cutover_v1') is not null or to_regclass('private.scouting_full_history_v1') is not null then raise exception 'SCOUTING_PRODUCTION_PREFLIGHT_CHANGED';end if;end $$;
-- UNAPPLIED hosted storage candidate. No release flag or router change.
-- Persist only immutable quotes, draws, receipts and request bindings; never a duplicate wallet.
create table if not exists private.scouting_full_history_v1 (
 account_id uuid primary key references auth.users(id) on delete cascade,
 payload jsonb not null check(jsonb_typeof(payload)='object' and payload->>'version'='1'
  and jsonb_typeof(payload->'ledger')='object' and jsonb_typeof(payload->'claims')='object'
  and jsonb_typeof(payload->'claimRequests')='array'
  and not ((payload->'ledger') ?| array['wallets','authority','account','characters'])),
 updated_at timestamptz not null default now()
);
alter table private.scouting_full_history_v1 enable row level security;
revoke all on private.scouting_full_history_v1 from public,anon,authenticated,service_role;
grant select,insert,update on private.scouting_full_history_v1 to service_role;
-- Do not allow client access to frozen random seeds, private history or spendable projections.


-- UNAPPLIED hosted cutover marker. No activation or database login provisioning.
-- Only an operator may advance this singleton after legacy dispatch is fenced.
create table if not exists private.scouting_hosted_cutover_v1(
 singleton boolean primary key default true check(singleton),
 phase text not null default 'legacy' check(phase in ('legacy','drain','scouting')),
 gates_passed boolean not null default false,
 check(not gates_passed or phase='scouting')
);
insert into private.scouting_hosted_cutover_v1(singleton) values(true) on conflict do nothing;
alter table private.scouting_hosted_cutover_v1 enable row level security;
revoke all on private.scouting_hosted_cutover_v1 from public,anon,authenticated,service_role;
grant select on private.scouting_hosted_cutover_v1 to service_role;
-- The operator must take this same exclusive advisory lock before changing
-- either the private cutover marker or the public runtime policy.

-- Serialize actual changes with in-flight hosted operations, not just callers
-- that remember to acquire the advisory lock.
create or replace function private.scouting_hosted_cutover_lock_v1()
returns trigger language plpgsql security invoker set search_path=pg_catalog
as $$ begin
 perform pg_advisory_xact_lock(hashtextextended('scouting-hosted-cutover-v1',0));
 return null;
end $$;
revoke all on function private.scouting_hosted_cutover_lock_v1() from public,anon,authenticated;
grant execute on function private.scouting_hosted_cutover_lock_v1() to service_role;
create trigger scouting_hosted_cutover_lock_v1 before insert or update or delete or truncate on private.scouting_hosted_cutover_v1 for each statement execute function private.scouting_hosted_cutover_lock_v1();
create trigger scouting_hosted_runtime_lock_v1 before insert or update or delete or truncate on public.scouting_runtime_config_v1 for each statement execute function private.scouting_hosted_cutover_lock_v1();


-- Unapplied hosted custody candidate. Runtime remains disabled; no activation in this file.
-- Protects reserved companions and their owning character until the claim is settled.
create or replace function private.scouting_saved_busy_ids_v1(s jsonb)
returns text[] language sql immutable security invoker set search_path=pg_catalog,public,pg_temp as $$
 select coalesce(array_agg(distinct id) filter(where id is not null),'{}'::text[]) from (
  select s#>>'{character,equippedCombatCompanionId}' id
  union all select x#>>'{character,equippedCombatCompanionId}' from jsonb_array_elements(coalesce(s->'otherCharacters','[]')) x
  union all select jsonb_array_elements_text(coalesce(s#>'{account,companionTrialProgress,season,activeRun,teamCompanionIds}','[]'))
  union all select jsonb_array_elements_text(coalesce(s#>'{account,companionTrialProjection,teamCompanionIds}','[]')) where nullif(s#>>'{account,companionTrialProjection,activeRunId}','') is not null
  union all select jsonb_array_elements_text(coalesce(x->'companionIds','[]')) from jsonb_array_elements(coalesce(s#>'{account,companionAssignments}','[]')) x where coalesce(x->>'status','') not in ('claimed','cancelled')
 ) busy;
$$;
create or replace function private.scouting_reserved_ids_v1(p_account_id uuid)
returns text[] language sql stable security invoker set search_path=pg_catalog,public,pg_temp as $$
 select coalesce(array_agg(distinct id),'{}'::text[]) from public.scouting_assignments_v1 a cross join lateral unnest(a.companion_ids) id
 where a.account_id=p_account_id and a.status in ('active','completed');
$$;
-- All writes to the canonical save row take its row lock. Reject any new
-- persisted equip/Trial/legacy assignment overlap. A dispatch also advances
-- the save revision so a command simulated before reservation loses its CAS.
create or replace function private.scouting_save_custody_v1()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
begin
 if not coalesce((select released from public.scouting_runtime_config_v1 where singleton),false) then return new;end if;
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
end $$;
create trigger scouting_save_custody_v1 before insert or update of state on public.online_game_states
 for each row execute function private.scouting_save_custody_v1();
revoke all on function private.scouting_saved_busy_ids_v1(jsonb),private.scouting_reserved_ids_v1(uuid),private.scouting_save_custody_v1() from public,anon,authenticated;
grant execute on function private.scouting_saved_busy_ids_v1(jsonb),private.scouting_reserved_ids_v1(uuid),private.scouting_save_custody_v1() to service_role;


-- PostgREST service-only wrapper for the actual gameplay gateway. Private
-- reservation helpers and underlying tables remain inaccessible to clients.
create or replace function public.scouting_reserved_ids_server_v1(p_account_id uuid)
returns text[] language sql stable security invoker set search_path=pg_catalog
as $$ select private.scouting_reserved_ids_v1(p_account_id) $$;
revoke all on function public.scouting_reserved_ids_server_v1(uuid) from public,anon,authenticated;
grant execute on function public.scouting_reserved_ids_server_v1(uuid) to service_role;


-- UNAPPLIED: requires exploration-hosted-cutover-v1.sql.
create or replace function public.scouting_cutover_phase_server_v1()
returns text language sql stable security invoker set search_path=pg_catalog
as $$ select phase from private.scouting_hosted_cutover_v1 where singleton $$;
revoke all on function public.scouting_cutover_phase_server_v1() from public,anon,authenticated;
grant execute on function public.scouting_cutover_phase_server_v1() to service_role;
-- Pure comparison, separate from trigger for precise regression coverage.
create or replace function private.scouting_assert_legacy_drain_v1(prior jsonb,next_state jsonb,p_phase text)
returns void language plpgsql immutable security invoker set search_path=pg_catalog
as $guard$
declare n jsonb; o jsonb; nq jsonb; oq jsonb; na jsonb; oa jsonb; nr jsonb; oldr jsonb; cid text;
begin
 if p_phase='legacy' then return;end if;
 if p_phase not in ('drain','scouting') or p_phase is null then raise exception 'SCOUTING_CUTOVER_INVALID';end if;
 for n in select value from jsonb_array_elements(jsonb_build_array(next_state)||coalesce(next_state->'otherCharacters','[]'::jsonb)) loop
  cid:=n#>>'{character,id}';
  if cid is null then continue;end if;
  select z.value into o from jsonb_array_elements(jsonb_build_array(prior)||coalesce(prior->'otherCharacters','[]'::jsonb)) z where z.value#>>'{character,id}'=cid;
  select coalesce(jsonb_agg(z.value),'[]'::jsonb) into nq from jsonb_array_elements(coalesce(n#>'{character,activityQueue}','[]'::jsonb)) z where z.value->>'kind'='exploration';
  select coalesce(jsonb_agg(z.value),'[]'::jsonb) into oq from jsonb_array_elements(coalesce(o#>'{character,activityQueue}','[]'::jsonb)) z where z.value->>'kind'='exploration';
  if exists(select 1 from jsonb_array_elements(nq) as nn(item) group by nn.item having count(*)>(select count(*) from jsonb_array_elements(oq) as oo(item) where oo.item=nn.item)) then
   raise exception 'LEGACY_EXPLORATION_QUEUE_CLOSED';
  end if;
  na:=n->'activity'; oa:=o->'activity';
  if na->>'kind'='exploration' then
   if p_phase='scouting' then raise exception 'LEGACY_EXPLORATION_DISPATCH_CLOSED';end if;
   if oa->>'kind'='exploration' and na->>'targetId'=oa->>'targetId' and na->>'startedAtMs'=oa->>'startedAtMs' then null;
   elsif na->>'queueManaged'='true' and exists(
    select 1 from jsonb_array_elements(oq) as q(item) where q.item->>'targetId'=na->>'targetId'
    and (select count(*) from jsonb_array_elements(oq) as z(item) where z.item=q.item)>(select count(*) from jsonb_array_elements(nq) as z(item) where z.item=q.item)
   ) then null;
   else raise exception 'LEGACY_EXPLORATION_DISPATCH_CLOSED';end if;
  end if;
  if p_phase='scouting' and jsonb_array_length(nq)>0 then raise exception 'LEGACY_EXPLORATION_QUEUE_CLOSED';end if;
 end loop;
 for nr in select value from jsonb_array_elements(coalesce(next_state#>'{account,companionAssignments}','[]'::jsonb)) loop
  if coalesce(nr->>'status','') in ('claimed','cancelled') then continue;end if;
  select z.value into oldr from jsonb_array_elements(coalesce(prior#>'{account,companionAssignments}','[]'::jsonb)) z where z.value->>'assignmentId'=nr->>'assignmentId';
  if oldr is null or coalesce(oldr->>'status','') in ('claimed','cancelled')
   or oldr->'missionId' is distinct from nr->'missionId' or oldr->'companionIds' is distinct from nr->'companionIds'
   or oldr->'startedAt' is distinct from nr->'startedAt' or oldr->'endsAt' is distinct from nr->'endsAt'
   or oldr->'seed' is distinct from nr->'seed' or oldr->'missionVersion' is distinct from nr->'missionVersion'
  then raise exception 'LEGACY_COMPANION_DISPATCH_CLOSED';end if;
  if p_phase='scouting' then raise exception 'LEGACY_COMPANION_REPORT_NOT_DRAINED';end if;
 end loop;
end $guard$;
create or replace function private.scouting_legacy_dispatch_guard_v1()
returns trigger language plpgsql security invoker set search_path=pg_catalog
as $guard$
declare v_phase text; v_prior jsonb:='{}';
begin
 perform pg_advisory_xact_lock_shared(hashtextextended('scouting-hosted-cutover-v1',0));
 select g.phase into strict v_phase from private.scouting_hosted_cutover_v1 g where singleton;
 if tg_op='UPDATE' then v_prior:=old.state;end if;
 perform private.scouting_assert_legacy_drain_v1(v_prior,new.state,v_phase);
 return new;
end $guard$;
revoke all on function private.scouting_assert_legacy_drain_v1(jsonb,jsonb,text),private.scouting_legacy_dispatch_guard_v1() from public,anon,authenticated;
grant execute on function private.scouting_assert_legacy_drain_v1(jsonb,jsonb,text),private.scouting_legacy_dispatch_guard_v1() to service_role;
create trigger scouting_legacy_dispatch_guard_v1 before insert or update of state on public.online_game_states
 for each row execute function private.scouting_legacy_dispatch_guard_v1();

-- Production global phase: no staging account allowlist or QA role.
create or replace function private.scouting_effective_phase_v1(p_account_id uuid)
returns text language sql stable security invoker set search_path=pg_catalog
as $$ select phase from private.scouting_hosted_cutover_v1 where singleton $$;
revoke all on function private.scouting_effective_phase_v1(uuid) from public,anon,authenticated;
grant execute on function private.scouting_effective_phase_v1(uuid) to service_role;
create or replace function public.scouting_cutover_phase_server_v1(p_account_id uuid)
returns text language sql stable security invoker set search_path=pg_catalog
as $$ select private.scouting_effective_phase_v1(p_account_id) $$;
revoke all on function public.scouting_cutover_phase_server_v1(uuid) from public,anon,authenticated;
grant execute on function public.scouting_cutover_phase_server_v1(uuid) to service_role;

-- UNAPPLIED hosted candidate; depends on the dormant hosted cutover foundation
-- from PR #2428. Installation does not change phase or release flags.
-- The mirror is never a separate XP ledger. A normal gameplay write cannot
-- replace the authoritative account XP with stale or client-derived data.
create or replace function private.scouting_account_projection_matches_v1(
 p_state jsonb,p_account_id uuid,p_xp bigint,p_slots integer
) returns boolean language sql immutable security invoker set search_path=pg_catalog
as $$
 select coalesce(p_state#>'{account,explorationProgress}' =
  jsonb_build_object('version',1,'accountId',p_account_id::text,'xp',p_xp,'retainedSlots',p_slots)
  and p_state#>>'{account,longTermAccountScopeId}'=p_account_id::text,false)
$$;
revoke all on function private.scouting_account_projection_matches_v1(jsonb,uuid,bigint,integer) from public,anon,authenticated;
grant execute on function private.scouting_account_projection_matches_v1(jsonb,uuid,bigint,integer) to service_role;
create or replace function private.scouting_account_projection_guard_v1()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
declare a public.account_exploration_v1%rowtype;
begin
 -- Serialize against the same global phase change as the hosted cutover guard.
 perform pg_advisory_xact_lock_shared(hashtextextended('scouting-hosted-cutover-v1',0));
 if private.scouting_effective_phase_v1(new.account_id) is distinct from 'scouting' then return new; end if;
 select * into a from public.account_exploration_v1 where account_id=new.account_id;
 if not found then
  -- New accounts may create a character before the first trusted migration.
  -- No fabricated projection can be installed before the canonical row exists.
  if new.state#>'{account,explorationProgress}' is not null and
     new.state#>'{account,explorationProgress}' <> 'null'::jsonb then
   raise exception 'SCOUTING_PROJECTION_WITHOUT_MIGRATION';
  end if;
  return new;
 end if;
 if not private.scouting_account_projection_matches_v1(new.state,new.account_id,a.xp,a.retained_slots) then
  raise exception 'SCOUTING_ACCOUNT_PROJECTION_DRIFT';
 end if;
 return new;
end $$;
revoke all on function private.scouting_account_projection_guard_v1() from public,anon,authenticated;
grant execute on function private.scouting_account_projection_guard_v1() to service_role;
create trigger scouting_account_projection_guard_v1
 before insert or update of state on public.online_game_states
 for each row execute function private.scouting_account_projection_guard_v1();

do $verify$ begin
 if (select phase from private.scouting_hosted_cutover_v1 where singleton) is distinct from 'legacy'
 or (select released from public.scouting_runtime_config_v1 where singleton) is distinct from false
 or (select gates_passed from private.scouting_hosted_cutover_v1 where singleton) is distinct from false
 or exists(select 1 from public.scouting_assignments_v1)
 or exists(select 1 from public.scouting_claims_v1)
 or to_regclass('private.scouting_hosted_qa_scope_v1') is not null
 or has_table_privilege('authenticated','private.scouting_full_history_v1','SELECT')
 or has_table_privilege('anon','private.scouting_full_history_v1','SELECT')
 then raise exception 'SCOUTING_PRODUCTION_DORMANT_VERIFICATION';end if;
end $verify$;
