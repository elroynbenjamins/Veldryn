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
