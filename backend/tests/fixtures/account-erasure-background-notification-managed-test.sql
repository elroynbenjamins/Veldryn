-- Outer rollback transaction; compose gameplay, Auth bridge, client policies, social actor, recipient/reminder and background notification candidates.
-- Managed rollback-only. Actual patched definitions, but dispatch runs
-- exclusively on fixture tables and a local fake HTTP transport.
create schema erasure_push_fixture;
create table erasure_push_fixture.dungeon_push_outbox_v1(id bigint primary key,account_id uuid,installation_id text,week_key date,attempt_count int default 0,status text default 'pending',next_attempt_at timestamptz,net_request_id bigint,submitted_at timestamptz,last_error text);
create table erasure_push_fixture.dungeon_push_devices_v1(account_id uuid,installation_id text,expo_push_token text,dungeon_reminders_enabled boolean);
create table erasure_push_fixture.coop_reward_charge_balances(account_id uuid,charges int,next_charge_at timestamptz,week_key date,weekly_used int);
create table erasure_push_fixture.sent(id bigint generated always as identity,body jsonb);
create function erasure_push_fixture.fake_http_post(url text,body jsonb,headers jsonb,timeout_milliseconds integer) returns bigint language sql set search_path='' as $$insert into erasure_push_fixture.sent(body) values(body) returning id$$;
create function erasure_push_fixture.dungeon_reminder_availability_v1(c int,n timestamptz,w date,u int,p timestamptz) returns jsonb language sql immutable as $$select jsonb_build_object('charges',c,'remaining',12-u)$$;
-- Read the installed patched dispatcher, remap only the reviewed relations
-- and transport. Verify no reference remains to real HTTP or live tables.
do $fixture$
declare def text;
begin
 def:=pg_get_functiondef('private.dispatch_saturday_dungeon_push_v1(timestamptz)'::regprocedure);
 def:=replace(def,'FUNCTION private.dispatch_saturday_dungeon_push_v1','FUNCTION erasure_push_fixture.dispatch_saturday_dungeon_push_v1');
 def:=replace(def,'private.dungeon_push_outbox_v1','erasure_push_fixture.dungeon_push_outbox_v1');
 def:=replace(def,'public.dungeon_push_devices_v1','erasure_push_fixture.dungeon_push_devices_v1');
 def:=replace(def,'public.coop_reward_charge_balances','erasure_push_fixture.coop_reward_charge_balances');
 def:=replace(def,'private.dungeon_reminder_availability_v1','erasure_push_fixture.dungeon_reminder_availability_v1');
 def:=replace(def,'net.http_post','erasure_push_fixture.fake_http_post');
 if position('net.http_post' in def)>0 or position('private.dungeon_push_outbox_v1' in def)>0 or position('public.' in def)>0 or position('erasure_push_fixture.fake_http_post' in def)=0 then raise exception 'FIXTURE_REMAP';end if;
 execute def;
 revoke all on function erasure_push_fixture.dispatch_saturday_dungeon_push_v1(timestamptz) from public,anon,authenticated,service_role;
end $fixture$;
insert into auth.users(id,is_anonymous) values('d38e0000-1212-4c33-9abc-000000000231',false),('d38e0000-1212-4c33-9abc-000000000232',false),('d38e0000-1212-4c33-9abc-000000000233',false);
insert into private.account_erasure_write_fence_candidate(account_id,fenced) values('d38e0000-1212-4c33-9abc-000000000231',true),('d38e0000-1212-4c33-9abc-000000000232',false);
insert into erasure_push_fixture.dungeon_push_outbox_v1(id,account_id,installation_id,week_key,next_attempt_at)
 values(1,'d38e0000-1212-4c33-9abc-000000000231','a','2026-11-30','2026-12-03'),(2,'d38e0000-1212-4c33-9abc-000000000232','b','2026-11-30','2026-12-03'),(3,'d38e0000-1212-4c33-9abc-000000000233','c','2026-11-30','2026-12-03');
insert into erasure_push_fixture.dungeon_push_devices_v1 values('d38e0000-1212-4c33-9abc-000000000231','a','fixture-fenced',true),('d38e0000-1212-4c33-9abc-000000000232','b','fixture-open',true),('d38e0000-1212-4c33-9abc-000000000233','c','fixture-unprovisioned',true);
insert into erasure_push_fixture.coop_reward_charge_balances values('d38e0000-1212-4c33-9abc-000000000231',2,null,'2026-11-30',0),('d38e0000-1212-4c33-9abc-000000000232',2,null,'2026-11-30',0),('d38e0000-1212-4c33-9abc-000000000233',2,null,'2026-11-30',0);
do $test$
begin
 if private.erasure_background_account_open_candidate('d38e0000-1212-4c33-9abc-000000000231') or private.erasure_background_account_open_candidate('d38e0000-1212-4c33-9abc-000000000233') or not private.erasure_background_account_open_candidate('d38e0000-1212-4c33-9abc-000000000232') then raise exception 'BACKGROUND_ELIGIBILITY';end if;
 if erasure_push_fixture.dispatch_saturday_dungeon_push_v1('2026-12-03T12:00:00Z')<>1 then raise exception 'DISPATCH_COUNT';end if;
 if (select count(*) from erasure_push_fixture.sent)<>1 or not exists(select 1 from erasure_push_fixture.sent where body->>'to'='fixture-open') then raise exception 'WRONG_DISPATCH';end if;
 if (select count(*) from erasure_push_fixture.dungeon_push_outbox_v1 where status='pending' and attempt_count=0 and id in (1,3))<>2 then raise exception 'FENCED_OUTBOX_CHANGED';end if;
 if erasure_push_fixture.dispatch_saturday_dungeon_push_v1('2026-12-03T12:00:00Z')<>0 then raise exception 'DUPLICATE_DISPATCH';end if;
 if position('private.erasure_background_account_open_candidate' in pg_get_functiondef('private.enqueue_afk_reminders_v1(timestamptz)'::regprocedure))=0 then raise exception 'BACKGROUND_PATCH_MISSING';end if;
if position('private.erasure_background_account_open_candidate' in pg_get_functiondef('private.enqueue_dungeon_reminders_v1(timestamptz)'::regprocedure))=0 then raise exception 'BACKGROUND_PATCH_MISSING';end if;
if position('private.erasure_background_account_open_candidate' in pg_get_functiondef('private.enqueue_saturday_dungeon_push_v1(timestamptz)'::regprocedure))=0 then raise exception 'BACKGROUND_PATCH_MISSING';end if;
if position('private.erasure_background_account_open_candidate' in pg_get_functiondef('private.dispatch_saturday_dungeon_push_v1(timestamptz)'::regprocedure))=0 then raise exception 'BACKGROUND_PATCH_MISSING';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,'private.erasure_background_account_open_candidate(uuid)','EXECUTE')) then raise exception 'BACKGROUND_ACL';end if;
end $test$;
select true as assertions_passed,4 as patched_worker_definitions,(select count(*) from erasure_push_fixture.sent) as simulated_notifications;
