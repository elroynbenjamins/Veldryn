-- Rollback-only staging test. Run after the projection guard candidate.
-- Uses synthetic accounts, never the existing QA account or player saves.
grant veldryn_scouting_hosted_qa to postgres with set true, inherit false;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); st jsonb; other_st jsonb;
begin
 if exists(select 1 from private.scouting_hosted_qa_scope_v1) or (select released from public.scouting_runtime_config_v1 where singleton) is distinct from false or (select phase from private.scouting_hosted_cutover_v1 where singleton) is distinct from 'legacy' then raise exception 'projection QA requires empty scope and closed global gate'; end if;
 insert into auth.users(id,aud,role,created_at,updated_at) values(a,'authenticated','authenticated',now(),now()),(b,'authenticated','authenticated',now(),now());
 insert into public.characters(id,account_id,name,class_id,level,gold) values(c,a,'Projection QA','BASTION',10,100),(d,b,'Other projection QA','BASTION',10,100);
 st:=jsonb_build_object('character',jsonb_build_object('id',c,'gold',100),'account',jsonb_build_object('longTermAccountScopeId',a::text,'explorationProgress',jsonb_build_object('version',1,'accountId',a::text,'xp',0,'retainedSlots',1)));
 other_st:=jsonb_build_object('character',jsonb_build_object('id',d,'gold',100),'account','{}'::jsonb);
 insert into public.online_game_states(account_id,character_id,state,revision) values(a,c,st,0),(b,d,other_st,0) on conflict(account_id) do update set character_id=excluded.character_id,state=excluded.state,revision=0;
 insert into public.account_exploration_v1(account_id,xp,level,retained_slots,source_character_ids,migrated_at) values(a,0,1,1,array[c],now());
 insert into private.scouting_hosted_qa_scope_v1(account_id,phase) values(a,'scouting');
 set local role veldryn_scouting_hosted_qa;
 update public.online_game_states set state=st,revision=revision+1 where account_id=a;
 if not found then raise exception 'scoped valid projection update missing'; end if;
 begin
  update public.online_game_states set state=jsonb_set(st,'{account,explorationProgress,xp}','1') where account_id=a;
  raise exception 'stale projection accepted';
 exception when raise_exception then if sqlerrm<>'SCOUTING_ACCOUNT_PROJECTION_DRIFT' then raise; end if; end;
 begin
  update public.online_game_states set state=st #- '{account,explorationProgress}' where account_id=a;
  raise exception 'missing projection accepted';
 exception when raise_exception then if sqlerrm<>'SCOUTING_ACCOUNT_PROJECTION_DRIFT' then raise; end if; end;
 begin
  update public.online_game_states set state=jsonb_set(st,'{account,explorationProgress,accountId}',to_jsonb(b::text)) where account_id=a;
  raise exception 'foreign projection accepted';
 exception when raise_exception then if sqlerrm<>'SCOUTING_ACCOUNT_PROJECTION_DRIFT' then raise; end if; end;
 reset role;
 set local role service_role;
 update public.online_game_states set state=other_st,revision=revision+1 where account_id=b;
 reset role;
 if (select revision from public.online_game_states where account_id=a)<>1 or (select state from public.online_game_states where account_id=a) is distinct from st then raise exception 'unexpected scoped save change'; end if;
 if has_function_privilege('authenticated','private.scouting_account_projection_matches_v1(jsonb,uuid,bigint,integer)','EXECUTE') or has_function_privilege('anon','private.scouting_account_projection_matches_v1(jsonb,uuid,bigint,integer)','EXECUTE') then raise exception 'client exposure';end if;
end $test$;
