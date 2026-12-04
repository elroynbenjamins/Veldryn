-- Disposable CI only, not a real Supabase database.
create schema auth;
create table auth.users(id uuid primary key);
create table public.characters(id uuid primary key,account_id uuid not null references auth.users on delete cascade);
create table public.parties(id uuid primary key,leader_account_id uuid not null references auth.users on delete cascade,leader_character_id uuid not null references public.characters,status text not null);
create table public.party_members(party_id uuid not null references public.parties on delete cascade,account_id uuid not null references auth.users on delete cascade,character_id uuid not null references public.characters,left_at timestamptz);
create table public.party_contract_instances_v16(id uuid primary key,party_id uuid not null references public.parties on delete cascade,status text not null);
create table public.party_contract_reward_entitlements_v16(id uuid primary key,instance_id uuid not null references public.party_contract_instances_v16 on delete cascade,account_id uuid not null references auth.users on delete cascade,claimed_at timestamptz);
create table public.expedition_runs(id uuid primary key,created_by uuid not null references auth.users on delete cascade,controller_account_id uuid references auth.users on delete set null,status text not null);
create table public.expedition_run_members(run_id uuid not null references public.expedition_runs on delete cascade,account_id uuid not null references auth.users on delete cascade,character_id uuid not null,source_account_id uuid,active_participant_account_id uuid);
create table public.coop_run_access_memberships(run_id uuid not null references public.expedition_runs on delete cascade,account_id uuid not null references auth.users on delete cascade,active boolean not null);
create table public.coop_reward_entitlements(id uuid primary key,run_id uuid not null references public.expedition_runs on delete cascade,recipient_account_id uuid not null references auth.users on delete cascade,character_id uuid,claimed_at timestamptz);
create table public.matchmaking_tickets(account_id uuid,character_id uuid not null,mode text not null,status text not null,heartbeat_expires_at timestamptz);
create table public.live_dungeon_account_slots(account_id uuid not null,character_id uuid not null,run_id uuid);
create table public.coop_ready_checks(party_id uuid not null,run_id uuid,status text not null);
create function pg_temp.uid(i integer) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid $$;
insert into auth.users select pg_temp.uid(i) from generate_series(1,4) i;
insert into public.characters values(pg_temp.uid(11),pg_temp.uid(1)),(pg_temp.uid(12),pg_temp.uid(1)),(pg_temp.uid(21),pg_temp.uid(2)),(pg_temp.uid(31),pg_temp.uid(3));
insert into public.parties values (pg_temp.uid(101),pg_temp.uid(1),pg_temp.uid(12),'active'),(pg_temp.uid(102),pg_temp.uid(2),pg_temp.uid(21),'active');
insert into public.party_members values
 (pg_temp.uid(101),pg_temp.uid(1),pg_temp.uid(11),null),(pg_temp.uid(101),pg_temp.uid(2),pg_temp.uid(21),null),(pg_temp.uid(102),pg_temp.uid(1),pg_temp.uid(12),now());
insert into public.party_contract_instances_v16 values(pg_temp.uid(111),pg_temp.uid(101),'active'),(pg_temp.uid(112),pg_temp.uid(102),'active');
insert into public.party_contract_reward_entitlements_v16 values
 (pg_temp.uid(121),pg_temp.uid(111),pg_temp.uid(2),null),(pg_temp.uid(122),pg_temp.uid(111),pg_temp.uid(2),now()),(pg_temp.uid(123),pg_temp.uid(111),pg_temp.uid(1),null),(pg_temp.uid(124),pg_temp.uid(112),pg_temp.uid(3),null);
insert into public.expedition_runs values
 (pg_temp.uid(201),pg_temp.uid(1),pg_temp.uid(2),'completed'),(pg_temp.uid(202),pg_temp.uid(2),pg_temp.uid(2),'active'),
 (pg_temp.uid(203),pg_temp.uid(3),pg_temp.uid(1),'active'),(pg_temp.uid(204),pg_temp.uid(3),null,'completed'),(pg_temp.uid(205),pg_temp.uid(3),null,'completed');
insert into public.expedition_run_members values
 (pg_temp.uid(202),pg_temp.uid(2),pg_temp.uid(21),pg_temp.uid(1),null),
 (pg_temp.uid(204),pg_temp.uid(2),pg_temp.uid(12),null,null);
insert into public.coop_run_access_memberships values(pg_temp.uid(202),pg_temp.uid(1),true);
insert into public.coop_reward_entitlements values
 (pg_temp.uid(211),pg_temp.uid(201),pg_temp.uid(2),pg_temp.uid(21),null),
 (pg_temp.uid(212),pg_temp.uid(201),pg_temp.uid(3),pg_temp.uid(31),now()),
 (pg_temp.uid(213),pg_temp.uid(202),pg_temp.uid(1),pg_temp.uid(12),null),
 (pg_temp.uid(214),pg_temp.uid(205),pg_temp.uid(3),pg_temp.uid(31),null);
insert into public.matchmaking_tickets values
 (null,pg_temp.uid(12),'live','queued',now()+interval '1 hour'),
 (pg_temp.uid(1),pg_temp.uid(11),'live','reserved',null),
 (pg_temp.uid(1),pg_temp.uid(11),'live','queued',now()-interval '1 hour'),
 (pg_temp.uid(1),pg_temp.uid(11),'offline','matched',null);
insert into public.live_dungeon_account_slots values(pg_temp.uid(1),pg_temp.uid(12),pg_temp.uid(202));
insert into public.coop_ready_checks values(pg_temp.uid(101),null,'pending'),(pg_temp.uid(102),pg_temp.uid(202),'completed');
