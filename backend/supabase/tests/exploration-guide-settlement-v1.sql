-- Staging rollback transaction only; install candidate first in same transaction.
do $test$
declare a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); r jsonb; x jsonb; aid text; cmd jsonb:='{"kind":"route","routeId":"scout2:SCOUT_GREENFIELDS","companionIds":[]}';
begin
 insert into auth.users(id,aud,role,created_at,updated_at) values(a,'authenticated','authenticated',now(),now());
 insert into public.characters(id,account_id,name,class_id,level,gold) values(c,a,'Guide QA','BASTION',10,100);
 insert into public.online_game_states(account_id,character_id,state,revision) values(a,c,jsonb_build_object('character',jsonb_build_object('id',c,'gold',100),'skills',jsonb_build_array(jsonb_build_object('skillId','exploration','xp',0,'level',1)),'account','{}'::jsonb),0) on conflict(account_id) do update set character_id=excluded.character_id,state=excluded.state,revision=0;
 insert into public.account_exploration_v1(account_id,xp,level,retained_slots,source_character_ids,migrated_at) values(a,0,1,1,array[c],now());
 insert into public.character_scouting_access_v1(account_id,character_id,migrated_at) values(a,c,now());
 set local role service_role;
 begin perform public.scouting_dispatch_server_v1(a,c,cmd,'guideqa_start',now());raise exception 'unexpected release';exception when raise_exception then if sqlerrm<>'SCOUTING_2_NOT_RELEASED' then raise;end if;end;
 reset role;
 update public.scouting_runtime_config_v1 set released=true where singleton;
 set local role service_role;
 r:=public.scouting_dispatch_server_v1(a,c,cmd,'guideqa_start',now()-interval '1 day');
 aid:=r#>>'{assignment,assignmentId}';
 if aid is null or (r#>>'{assignment,endsAt}')::timestamptz<clock_timestamp() or r#>>'{assignment,explorationXp}' is distinct from '24' then raise exception 'dispatch mismatch';end if;
 x:=public.scouting_dispatch_server_v1(a,c,cmd,'guideqa_start',now());
 if x#>>'{assignment,assignmentId}' is distinct from aid or x->>'idempotentReplay' is distinct from 'true' then raise exception 'dispatch replay mismatch';end if;
 begin perform public.scouting_claim_server_v1(a,c,aid,'guideqa_claim',now()+interval '1 day');raise exception 'early claim allowed';exception when raise_exception then if sqlerrm<>'SCOUTING_NOT_READY' then raise;end if;end;
 reset role;
 update public.scouting_assignments_v1 set started_at=now()-interval '2 minutes',ends_at=now()-interval '1 minute' where account_id=a and assignment_id=aid;
 set local role service_role;
 r:=public.scouting_claim_server_v1(a,c,aid,'guideqa_claim',now());
 if r->>'explorationXpAwarded' is distinct from '24' or r#>>'{reward,discoveryId}' is distinct from 'SCOUT_GREENFIELDS' then raise exception 'claim mismatch';end if;
 x:=public.scouting_claim_server_v1(a,c,aid,'guideqa_claim',now());
 if x->>'idempotentReplay' is distinct from 'true' then raise exception 'claim replay mismatch';end if;
 reset role;
 if (select xp from public.account_exploration_v1 where account_id=a)<>24 or (select count(*) from public.scouting_claims_v1 where account_id=a)<>1 then raise exception 'persistent claim mismatch';end if;
end $test$;
