-- Transactional synthetic-account RPC acceptance. No fixtures survive rollback.
do $qa$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid();
 p jsonb; q jsonb; acc jsonb; hero jsonb; alt jsonb;
 frame text; fx text; icon text; card jsonb; count_cases integer:=0;
begin
 insert into auth.users(id,email) values(a,'normal-preview-owner-'||a||'@example.invalid'),(b,'normal-preview-viewer-'||b||'@example.invalid');
 insert into public.characters(id,account_id,name,class_id) values(c,a,'Preview QA','IRONWARDEN'),(d,a,'Preview Alt QA','DAWNKEEPER');
 insert into public.player_profiles(account_id,display_name,active_character_id) values(a,'Preview QA',c)
 on conflict(account_id) do update set active_character_id=excluded.active_character_id;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated','is_anonymous',false)::text,true);
 perform public.profile_extension_update_v43('public',false,c,'Preview QA',null,null,'{}','[]','{}','{}');
 insert into public.online_game_states(account_id,character_id,state) values(a,c,jsonb_build_object('character',jsonb_build_object('id',c,'classId','IRONWARDEN'),'account','{}'::jsonb,'otherCharacters','[]'::jsonb));
 for frame,fx,icon in select * from (values
 ('cosmetic:gloamward:arcane-frame','effect_gloamward_wisps','cosmetic:gloamward:portrait-seer'),
 ('cosmetic:frostbound:chime-frame','effect_frostbound_winter_veil','cosmetic:frostbound:portrait-oracle'),
 ('cosmetic:amberglass:loop-frame','effect_amberglass_ember_motes','cosmetic:amberglass:portrait-duelist'),
 ('cosmetic:briarbound:verdant-frame','effect_briarbound_verdant_whispers','cosmetic:briarbound:portrait-ranger'),
 ('cosmetic:tideborne:pearlframe','effect_tideborne_tidal_reverie','cosmetic:tideborne:portrait-siren'),
 ('cosmetic:clockwork:mechanism','effect_clockwork_aetherwork_pulse','cosmetic:clockwork:portrait-artificer'),
 ('cosmetic:stormforged:thunderframe','effect_stormforged_static_surge','cosmetic:stormforged:portrait-tempest'),
 ('cosmetic:crimson-oath:oathguard','effect_crimson_oath_scarlet_reverence','cosmetic:crimson-oath:portrait-justicar')
 ) v(frame,fx,icon) loop
  acc:=jsonb_build_object('entitlements',jsonb_build_object('profile_cosmetics_tester_v1',true),'profileIconId',icon,'unlockedProfileIconIds',jsonb_build_array(icon),'unlockedProfileBorderIds',jsonb_build_array(frame),'unlockedProfileEffectIds',jsonb_build_array(fx));
  hero:=jsonb_build_object('id',c,'name','Preview QA','classId','IRONWARDEN','profileIconId',icon,'profileBorderId',frame,'profileEffectId',fx);
  alt:=hero||jsonb_build_object('id',d,'name','Preview Alt QA','classId','DAWNKEEPER');
  update public.online_game_states set state=jsonb_build_object('account',acc,'character',hero,'otherCharacters',jsonb_build_array(jsonb_build_object('character',alt,'skills','[]'::jsonb)),'skills','[]'::jsonb) where account_id=a;
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated','is_anonymous',false)::text,true);
  p:=public.profile_public_v43(a);q:=public.profile_character_public_v1(a,d);
  if p is null or q is null or p->>'borderId' is distinct from frame or q->>'borderId' is distinct from frame or p->>'effectId' is distinct from fx or q->>'effectId' is distinct from fx or p#>>'{character,profileIconId}' is distinct from icon or q#>>'{character,profileIconId}' is distinct from icon or q#>>'{character,id}' is distinct from d::text then raise exception 'owned preview projection rejected: % / %',frame,p;end if;
  update public.online_game_states set state=jsonb_set(state,'{account}',acc-'entitlements') where account_id=a;
  p:=public.profile_public_v43(a);q:=public.profile_character_public_v1(a,d);
  if p is null or q is null or p->>'borderId' is not null or q->>'borderId' is not null or p->>'effectId' is not null or q->>'effectId' is not null or p#>>'{character,profileIconId}' is distinct from 'class:IRONWARDEN' or q#>>'{character,profileIconId}' is distinct from 'class:DAWNKEEPER' then raise exception 'ordinary account preview leaked: %',frame;end if;
  update public.online_game_states set state=jsonb_set(state,'{account}',acc-'unlockedProfileIconIds'-'unlockedProfileBorderIds'-'unlockedProfileEffectIds') where account_id=a;
  p:=public.profile_public_v43(a);q:=public.profile_character_public_v1(a,d);
  if p is null or q is null or p->>'borderId' is not null or q->>'borderId' is not null or p->>'effectId' is not null or q->>'effectId' is not null or p#>>'{character,profileIconId}' is distinct from 'class:IRONWARDEN' or q#>>'{character,profileIconId}' is distinct from 'class:DAWNKEEPER' then raise exception 'revoked ownership leaked: %',frame;end if;
  count_cases:=count_cases+6;
 end loop;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated','is_anonymous',false)::text,true);
 perform public.profile_extension_update_v43('private',false,c,'Private QA',null,null,'{}','[]','{}','{}');
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated','is_anonymous',false)::text,true);
 if public.profile_public_v43(a) is not null or public.profile_character_public_v1(a,d) is not null then raise exception 'private visibility bypass';end if;
 if count_cases<>48 then raise exception 'wrong case count';end if;
end $qa$;
