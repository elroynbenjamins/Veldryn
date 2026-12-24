-- RECOVERED PRODUCTION HISTORY — REVIEW ONLY. DO NOT REPLAY.
-- Source: supabase_migrations.schema_migrations, production version 20261209211429.
-- Original recorded SQL follows unchanged.
-- Production-only restricted writer. Keep NOLOGIN until secure operator setup.
do $$ begin
 if (select phase from private.scouting_hosted_cutover_v1 where singleton) is distinct from 'legacy'
 or (select released from public.scouting_runtime_config_v1 where singleton) is distinct from false
 or exists(select 1 from pg_roles where rolname in ('veldryn_scouting_production','veldryn_scouting_production_login')) then raise exception 'SCOUTING_PRODUCTION_ROLE_PREFLIGHT';end if;
end $$;
create role veldryn_scouting_production nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create role veldryn_scouting_production_login nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls password null;
grant veldryn_scouting_production to veldryn_scouting_production_login with admin false,inherit false,set true;
create function private.scouting_production_account_v1() returns uuid language sql stable security invoker set search_path=pg_catalog
as $$ select nullif(current_setting('veldryn.scouting_account_id',true),'')::uuid $$;
revoke all on function private.scouting_production_account_v1() from public,anon,authenticated,service_role;
grant execute on function private.scouting_production_account_v1() to veldryn_scouting_production;
grant usage on schema public,private,auth to veldryn_scouting_production;
grant select on private.scouting_hosted_cutover_v1,public.scouting_runtime_config_v1 to veldryn_scouting_production;
grant select(account_id,character_id,state,revision),update(state,revision,updated_at) on public.online_game_states to veldryn_scouting_production;
grant select(id,account_id,gold),update(gold,updated_at) on public.characters to veldryn_scouting_production;
grant select(character_id,gold),update(gold,updated_at) on public.character_wallets to veldryn_scouting_production;
grant select,insert,update(xp,level,credited_discovery_ids,updated_at) on public.account_exploration_v1 to veldryn_scouting_production;
grant select,insert,update(completed_route_ids,updated_at) on public.character_scouting_access_v1 to veldryn_scouting_production;
grant select,insert,update(status,claimed_at,reward_snapshot,updated_at) on public.scouting_assignments_v1 to veldryn_scouting_production;
grant select,insert on public.scouting_claims_v1 to veldryn_scouting_production;
grant select,insert,update(payload) on private.scouting_full_history_v1 to veldryn_scouting_production;
grant execute on function private.scouting_saved_busy_ids_v1(jsonb),private.scouting_reserved_ids_v1(uuid),private.scouting_save_custody_v1(),private.scouting_assert_legacy_drain_v1(jsonb,jsonb,text),private.scouting_legacy_dispatch_guard_v1() to veldryn_scouting_production;
grant execute on function private.scouting_effective_phase_v1(uuid),private.scouting_account_projection_matches_v1(jsonb,uuid,bigint,integer),private.scouting_account_projection_guard_v1(),public.scouting_skill_level_from_xp_v1(bigint),private.legacy_gem_exchange_state_v1(jsonb) to veldryn_scouting_production;
create policy scouting_production_gate_read on private.scouting_hosted_cutover_v1 for select to veldryn_scouting_production using(true);
create policy scouting_production_runtime_read on public.scouting_runtime_config_v1 for select to veldryn_scouting_production using(true);
create policy scouting_production_allow on public.online_game_states for all to veldryn_scouting_production using (account_id=(select private.scouting_production_account_v1())) with check (account_id=(select private.scouting_production_account_v1()));
create policy scouting_production_restrict on public.online_game_states as restrictive for all to veldryn_scouting_production using (account_id=(select private.scouting_production_account_v1())) with check (account_id=(select private.scouting_production_account_v1()));
create policy scouting_production_allow on public.characters for all to veldryn_scouting_production using (account_id=(select private.scouting_production_account_v1())) with check (account_id=(select private.scouting_production_account_v1()));
create policy scouting_production_restrict on public.characters as restrictive for all to veldryn_scouting_production using (account_id=(select private.scouting_production_account_v1())) with check (account_id=(select private.scouting_production_account_v1()));
create policy scouting_production_allow on public.account_exploration_v1 for all to veldryn_scouting_production using (account_id=(select private.scouting_production_account_v1())) with check (account_id=(select private.scouting_production_account_v1()));
create policy scouting_production_restrict on public.account_exploration_v1 as restrictive for all to veldryn_scouting_production using (account_id=(select private.scouting_production_account_v1())) with check (account_id=(select private.scouting_production_account_v1()));
create policy scouting_production_allow on public.character_scouting_access_v1 for all to veldryn_scouting_production using (account_id=(select private.scouting_production_account_v1())) with check (account_id=(select private.scouting_production_account_v1()));
create policy scouting_production_restrict on public.character_scouting_access_v1 as restrictive for all to veldryn_scouting_production using (account_id=(select private.scouting_production_account_v1())) with check (account_id=(select private.scouting_production_account_v1()));
create policy scouting_production_allow on public.scouting_assignments_v1 for all to veldryn_scouting_production using (account_id=(select private.scouting_production_account_v1())) with check (account_id=(select private.scouting_production_account_v1()));
create policy scouting_production_restrict on public.scouting_assignments_v1 as restrictive for all to veldryn_scouting_production using (account_id=(select private.scouting_production_account_v1())) with check (account_id=(select private.scouting_production_account_v1()));
create policy scouting_production_allow on public.scouting_claims_v1 for all to veldryn_scouting_production using (account_id=(select private.scouting_production_account_v1())) with check (account_id=(select private.scouting_production_account_v1()));
create policy scouting_production_restrict on public.scouting_claims_v1 as restrictive for all to veldryn_scouting_production using (account_id=(select private.scouting_production_account_v1())) with check (account_id=(select private.scouting_production_account_v1()));
create policy scouting_production_allow on private.scouting_full_history_v1 for all to veldryn_scouting_production using (account_id=(select private.scouting_production_account_v1())) with check (account_id=(select private.scouting_production_account_v1()));
create policy scouting_production_restrict on private.scouting_full_history_v1 as restrictive for all to veldryn_scouting_production using (account_id=(select private.scouting_production_account_v1())) with check (account_id=(select private.scouting_production_account_v1()));
create policy scouting_production_allow on public.character_wallets for all to veldryn_scouting_production using (exists(select 1 from public.characters c where c.id=character_id and c.account_id=(select private.scouting_production_account_v1()))) with check (exists(select 1 from public.characters c where c.id=character_id and c.account_id=(select private.scouting_production_account_v1())));
create policy scouting_production_restrict on public.character_wallets as restrictive for all to veldryn_scouting_production using (exists(select 1 from public.characters c where c.id=character_id and c.account_id=(select private.scouting_production_account_v1()))) with check (exists(select 1 from public.characters c where c.id=character_id and c.account_id=(select private.scouting_production_account_v1())));

do $verify$ begin
 if pg_has_role('veldryn_scouting_production_login','service_role','MEMBER') or pg_has_role('veldryn_scouting_production','service_role','MEMBER') or pg_has_role('veldryn_scouting_production_login','authenticated','MEMBER') or exists(select 1 from pg_roles where rolname in ('veldryn_scouting_production','veldryn_scouting_production_login') and (rolcanlogin or rolbypassrls or rolsuper or rolinherit or rolcreaterole or rolcreatedb)) or (select count(*) from pg_policies where policyname='scouting_production_restrict')<>8 then raise exception 'SCOUTING_PRODUCTION_ROLE_VERIFICATION';end if;
end $verify$;
