-- Read only the authoritative creation timestamp under the existing
-- character ownership policies. No write permission or policy is expanded.
do $$
begin
  if exists(select 1 from pg_roles where rolname='veldryn_scouting_production') then
    grant select(created_at) on public.characters to veldryn_scouting_production;
  end if;
  if exists(select 1 from pg_roles where rolname='veldryn_scouting_hosted_qa') then
    grant select(created_at) on public.characters to veldryn_scouting_hosted_qa;
  end if;
end $$;
