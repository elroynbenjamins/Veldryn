-- Permit the restricted, account-scoped drain operator to record later legacy
-- characters without changing the existing row-level ownership policies.
do $$ begin
  if exists(select 1 from pg_roles where rolname='veldryn_scouting_production') then
    grant update(retained_slots,source_character_ids) on public.account_exploration_v1 to veldryn_scouting_production;
  end if;
end $$;
