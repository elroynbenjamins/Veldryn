-- Staging rollback only; install role candidate first.
-- Test membership exists only within the rollback transaction.
grant veldryn_scouting_hosted_qa to postgres with set true, inherit false;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); st jsonb; n int; h jsonb:='{"version":1,"ledger":{"training":[],"camps":[],"claims":[]},"claims":{},"claimRequests":[],"surveys":{},"surveyOutcomes":{}}';
begin
 insert into auth.users(id,aud,role,created_at,updated_at) values(a,'authenticated','authenticated',now(),now()),(b,'authenticated','authenticated',now(),now());
 insert into public.characters(id,account_id,name,class_id,level,gold) values(c,a,'Scope QA','BASTION',10,100),(d,b,'Other QA','BASTION',10,100);
 insert into public.character_wallets(character_id,gold) values(c,100),(d,100) on conflict(character_id) do update set gold=100;
 st:=jsonb_build_object('character',jsonb_build_object('id',c,'gold',100),'account','{}'::jsonb);
 insert into public.online_game_states(account_id,character_id,state,revision) values(a,c,st,0),(b,d,jsonb_set(st,'{character,id}',to_jsonb(d)),0) on conflict(account_id) do update set character_id=excluded.character_id,state=excluded.state,revision=0;
 set local role veldryn_scouting_hosted_qa;
 if exists(select 1 from public.online_game_states) then raise exception 'empty allowlist readable';end if;
 reset role;
 insert into private.scouting_hosted_qa_scope_v1(account_id) values(a);
 set local role veldryn_scouting_hosted_qa;
 if (select count(*) from public.online_game_states)<>1 or (select count(id) from public.characters)<>1 or (select count(character_id) from public.character_wallets)<>1 then raise exception 'scope isolation failed';end if;
 perform account_id from public.online_game_states where account_id=a for update;
 update public.characters set gold=90,updated_at=now() where id=c;
 if not found then raise exception 'character update failed';end if;
 update public.character_wallets set gold=90,updated_at=now() where character_id=c;
 update public.online_game_states set state=jsonb_set(st,'{character,gold}','90'),revision=revision+1,updated_at=now() where account_id=a;
 insert into public.account_exploration_v1(account_id,xp,level,retained_slots,source_character_ids,migrated_at) values(a,0,1,1,array[c],now());
 insert into public.character_scouting_access_v1(account_id,character_id,migrated_at) values(a,c,now());
 insert into public.scouting_assignments_v1(account_id,assignment_id,request_id,character_id,kind,mission_id,companion_ids,started_at,ends_at,status,policy_version) values(a,'scope_qa_001','scope_qa_001',c,'camp','MISSION_SCOUT_2H',array['UNIT_001'],now()-interval '2 hours',now()-interval '1 minute','active','full-scouting-transaction-review-v1');
 insert into public.scouting_claims_v1(account_id,request_id,assignment_id,character_id,exploration_xp_awarded,reward,created_at) values(a,'scope_claim_001','scope_qa_001',c,24,'{}',now());
 update public.scouting_assignments_v1 set status='claimed',claimed_at=now(),reward_snapshot='{}',updated_at=now() where account_id=a;
 insert into private.scouting_full_history_v1(account_id,payload) values(a,h) on conflict(account_id) do update set payload=excluded.payload;
 update public.account_exploration_v1 set xp=24,level=1,credited_discovery_ids='{}',updated_at=now() where account_id=a;
 update public.character_scouting_access_v1 set completed_route_ids='{}',updated_at=now() where account_id=a;
 update public.online_game_states set state=st where account_id=b;
 get diagnostics n=row_count;if n<>0 then raise exception 'cross-account save write';end if;
 update public.characters set gold=999 where id=d;
 get diagnostics n=row_count;if n<>0 then raise exception 'cross-account gold write';end if;
 begin insert into private.scouting_full_history_v1(account_id,payload) values(b,h);raise exception 'cross-account insert allowed';exception when insufficient_privilege then null;end;
 begin update private.scouting_hosted_cutover_v1 set phase='scouting';raise exception 'gate write allowed';exception when insufficient_privilege then null;end;
 begin update private.scouting_hosted_qa_scope_v1 set account_id=b;raise exception 'allowlist write allowed';exception when insufficient_privilege then null;end;
 begin update public.characters set level=99 where id=c;raise exception 'level write allowed';exception when insufficient_privilege then null;end;
 begin delete from public.scouting_claims_v1 where account_id=a;raise exception 'claim delete allowed';exception when insufficient_privilege then null;end;
 reset role;
 if (select gold from public.characters where id=d)<>100 or (select state#>>'{character,gold}' from public.online_game_states where account_id=a)<>'90' then raise exception 'projection mismatch';end if;
 if pg_has_role('veldryn_scouting_hosted_qa','service_role','MEMBER') or pg_has_role('veldryn_scouting_hosted_qa','authenticated','MEMBER') or exists(select 1 from pg_roles where rolname='veldryn_scouting_hosted_qa' and (rolcanlogin or rolbypassrls or rolsuper)) then raise exception 'role overprivileged';end if;
end $test$;
