-- Staging or disposable DB only. Run after candidate function installation in same transaction, always roll back.
do $test$
declare a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); g uuid:=gen_random_uuid(); k text; item text; i int; r jsonb; replay jsonb; st jsonb; wallet bigint; projected bigint; rev bigint; w date:=(date_trunc('week',now() at time zone 'UTC'))::date;
begin
 insert into auth.users(id,aud,role,created_at,updated_at) values(a,'authenticated','authenticated',now(),now());
 insert into public.characters(id,account_id,name,class_id,level,gold) values(c,a,'WinterQA','BASTION',10,100);
 insert into public.character_wallets(character_id,gold) values(c,100) on conflict(character_id) do update set gold=100;
 insert into public.guilds(id,name,owner_account_id) values(g,'Winter QA Guild',a);
 insert into public.guild_members(guild_id,account_id,role) values(g,a,'leader') on conflict do nothing;
 insert into public.online_game_states(account_id,character_id,state,revision) values(a,c,jsonb_build_object('character',jsonb_build_object('id',c,'gold',100),'skills',jsonb_build_array(jsonb_build_object('skillId','woodcutting','level',1,'xp',190)),'settings','{}'::jsonb,'inventory',jsonb_build_object('stacks',(select jsonb_agg(jsonb_build_object('itemId',id,'quantity',20)) from unnest(array['GREENWOOD_LOG','IRONWOOD_LOG','CROWNWOOD_LOG','DUNEWOOD','WHITEPINE_LOG','CINDERWOOD_LOG','FROSTFALL_CHRISTMAS_LIGHTS_2026']) id))),0) on conflict(account_id) do update set character_id=excluded.character_id,state=excluded.state,revision=0;
 update public.live_events set enabled=true,config=coalesce(config,'{}'::jsonb)||'{"winterHearthGuildEnabled":true}'::jsonb where event_id='EVT_ANNUAL_012_2026';
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 set local role authenticated;
 for i in 1..6 loop
 item:=(array['GREENWOOD_LOG','IRONWOOD_LOG','CROWNWOOD_LOG','DUNEWOOD','WHITEPINE_LOG','CINDERWOOD_LOG'])[i]; k:='winterqa_'||i;
 r:=public.winter_hearth_2026_donate_v2(item,10,k,a,g,c::text,w);
 if (r->>'personalGold')::int is distinct from 10 or (r->>'personalWoodcuttingXp')::int is distinct from 10*i or (r->>'logsGoal')::int is distinct from 15000 or r->>'characterId' is distinct from c::text then raise exception 'reward mismatch %',i;end if;
 replay:=public.winter_hearth_2026_donate_v2(item,10,k,a,g,c::text,w);
 if replay is distinct from (r||'{"alreadyProcessed":true}'::jsonb) then raise exception 'replay mismatch %',i;end if;
 end loop;
 r:=public.winter_hearth_2026_donate_v2('FROSTFALL_CHRISTMAS_LIGHTS_2026',10,'winterqa_lights',a,g,c::text,w);
 if (r->>'personalGold')::int is distinct from 0 or (r->>'personalWoodcuttingXp')::int is distinct from 0 then raise exception 'light reward mismatch';end if;
 begin update public.characters set gold=999999 where id=c;raise exception 'direct gold write allowed';exception when insufficient_privilege then null;end;
 begin perform public.winter_hearth_2026_donate_v2('GREENWOOD_LOG',10,'winterqa_wrong',gen_random_uuid(),g,c::text,w);raise exception 'forged account allowed';exception when raise_exception then if sqlerrm<>'WINTER_HEARTH_CONTEXT_CHANGED' then raise;end if;end;
 reset role;
 select state,revision into st,rev from public.online_game_states where account_id=a;
 select cw.gold into wallet from public.character_wallets cw where cw.character_id=c;
 select ch.gold into projected from public.characters ch where ch.id=c;
 if (st#>>'{character,gold}')::bigint is distinct from 160 or (st#>>'{skills,0,xp}')::bigint is distinct from 400 or (st#>>'{skills,0,level}')::int is distinct from 2 or rev is distinct from 7 or wallet is distinct from 160 or projected is distinct from 160 then raise exception 'persisted reward mismatch';end if;
 if exists(select 1 from jsonb_array_elements(st#>'{inventory,stacks}') e where (e->>'quantity')::int<>10) then raise exception 'inventory mismatch';end if;
 begin update public.characters set gold=161 where id=c;raise exception 'unsettled projection allowed';exception when raise_exception then if sqlerrm<>'use_authoritative_gameplay' then raise;end if;end;
 begin update public.characters set level=99 where id=c;raise exception 'level write allowed';exception when raise_exception then if sqlerrm<>'use_authoritative_gameplay' then raise;end if;end;
end $test$;
