-- Outer rollback transaction; install gameplay fence, Auth bridge, then client policy candidate.
-- Rollback-only: synthetic Auth rows and simulated JWT claims, actual RLS.
insert into auth.users(id,is_anonymous) values('d38e0000-1212-4c33-9abc-000000000201',false),('d38e0000-1212-4c33-9abc-000000000202',false);
insert into auth.sessions(id,user_id,not_after) values('d38e0000-1212-4c33-9abc-000000000203','d38e0000-1212-4c33-9abc-000000000201',null),('d38e0000-1212-4c33-9abc-000000000204','d38e0000-1212-4c33-9abc-000000000202',null),('d38e0000-1212-4c33-9abc-000000000205','d38e0000-1212-4c33-9abc-000000000201',now()-interval '1 minute');
-- Existing account_settings policy permits UPDATE only. Seed as owner.
insert into public.account_settings(account_id,settings) values('d38e0000-1212-4c33-9abc-000000000201','{"test":1}');
set local role authenticated;
do $test$
declare n integer; denied boolean:=false;
begin
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000201',true); perform set_config('request.jwt.claim','',true); perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000201','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000203')::text,true);
 if auth.uid() is distinct from 'd38e0000-1212-4c33-9abc-000000000201'::uuid or auth.jwt()->>'session_id' is distinct from 'd38e0000-1212-4c33-9abc-000000000203' then raise exception 'FIXTURE_CLAIMS';end if;
 if not private.erasure_client_write_allowed_candidate('d38e0000-1212-4c33-9abc-000000000201') then raise exception 'VALID_HELPER_DENIED';end if;
 update public.account_settings set settings='{"test":2}' where account_id='d38e0000-1212-4c33-9abc-000000000201';
 get diagnostics n=row_count;if n<>1 then raise exception 'VALID_UPDATE_DENIED';end if;
 insert into public.account_game_guide_state(account_id) values('d38e0000-1212-4c33-9abc-000000000201');
 if private.erasure_client_write_allowed_candidate('d38e0000-1212-4c33-9abc-000000000202') then raise exception 'FOREIGN_ACCOUNT_VERDICT';end if;
 begin insert into public.account_game_guide_state(account_id) values('d38e0000-1212-4c33-9abc-000000000202');exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'FOREIGN_INSERT';end if;
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000201',true); perform set_config('request.jwt.claim','',true); perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000201','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000204')::text,true);
 update public.account_settings set settings='{"test":3}' where account_id='d38e0000-1212-4c33-9abc-000000000201';
 get diagnostics n=row_count;if n<>0 then raise exception 'FOREIGN_SESSION_UPDATE';end if;
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000201',true); perform set_config('request.jwt.claim','',true); perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000201','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000205')::text,true);
 update public.account_settings set settings='{"test":4}' where account_id='d38e0000-1212-4c33-9abc-000000000201';
 get diagnostics n=row_count;if n<>0 then raise exception 'EXPIRED_SESSION_UPDATE';end if;
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000201',true); perform set_config('request.jwt.claim','',true); perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000201','role','authenticated','session_id','bad')::text,true);
 if private.erasure_client_write_allowed_candidate('d38e0000-1212-4c33-9abc-000000000201') then raise exception 'MALFORMED_SESSION';end if;
end $test$;
reset role;
update private.account_erasure_write_fence_candidate set fenced=true where account_id='d38e0000-1212-4c33-9abc-000000000201';
set local role authenticated;
do $test$
declare n integer;
begin
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000201',true); perform set_config('request.jwt.claim','',true); perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000201','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000203')::text,true);
 update public.account_settings set settings='{"test":5}' where account_id='d38e0000-1212-4c33-9abc-000000000201';
 get diagnostics n=row_count;if n<>0 then raise exception 'FENCED_UPDATE';end if;
 if private.erasure_client_write_allowed_candidate('d38e0000-1212-4c33-9abc-000000000201') then raise exception 'FENCED_HELPER';end if;
end $test$;
reset role;
delete from auth.sessions where id='d38e0000-1212-4c33-9abc-000000000204';
set local role authenticated;
do $test$
declare denied boolean:=false;
begin
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000202',true); perform set_config('request.jwt.claim','',true); perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000202','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000204')::text,true);
 begin insert into public.account_game_guide_state(account_id) values('d38e0000-1212-4c33-9abc-000000000202');exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'REVOKED_SESSION_INSERT';end if;
end $test$;
reset role;
do $test$
begin
 if (select count(*) from pg_policy where polname in ('erasure_client_insert_candidate','erasure_client_update_candidate','erasure_client_delete_candidate') and not polpermissive)<>30 then raise exception 'POLICY_COUNT';end if;
 if not exists(select 1 from public.account_settings where account_id='d38e0000-1212-4c33-9abc-000000000201' and settings='{"test":2}'::jsonb) or exists(select 1 from public.account_game_guide_state where account_id='d38e0000-1212-4c33-9abc-000000000202') then raise exception 'STATE_CHANGED';end if;
end $test$;
select true as assertions_passed,30 as restrictive_policies;
