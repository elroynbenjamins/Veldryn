-- Pure helper rollback rehearsal. Create isolated schema and substitute private.normal_preview_ with vd_normal_preview_review.normal_preview_ in draft and this file. No public RPC replacements.
do $test$
declare k text; id text; field text; a jsonb; p jsonb; r jsonb; n integer:=0;
begin
 for k,id in select * from (values
 ('effect','effect_gloamward_wisps'),
 ('border','cosmetic:gloamward:arcane-frame'),
 ('effect','effect_frostbound_winter_veil'),
 ('border','cosmetic:frostbound:chime-frame'),
 ('effect','effect_amberglass_ember_motes'),
 ('border','cosmetic:amberglass:loop-frame'),
 ('effect','effect_briarbound_verdant_whispers'),
 ('border','cosmetic:briarbound:verdant-frame'),
 ('icon','cosmetic:gloamward:portrait-seer'),
 ('icon','cosmetic:gloamward:portrait-magus'),
 ('icon','cosmetic:frostbound:portrait-oracle'),
 ('icon','cosmetic:frostbound:portrait-warden'),
 ('icon','cosmetic:amberglass:portrait-duelist'),
 ('icon','cosmetic:amberglass:portrait-vanguard'),
 ('icon','cosmetic:briarbound:portrait-ranger'),
 ('icon','cosmetic:briarbound:portrait-warden'),
 ('border','cosmetic:tideborne:pearlframe'),
 ('effect','effect_tideborne_tidal_reverie'),
 ('icon','cosmetic:tideborne:portrait-siren'),
 ('icon','cosmetic:tideborne:portrait-corsair'),
 ('border','cosmetic:clockwork:mechanism'),
 ('effect','effect_clockwork_aetherwork_pulse'),
 ('icon','cosmetic:clockwork:portrait-artificer'),
 ('icon','cosmetic:clockwork:portrait-engineer'),
 ('border','cosmetic:stormforged:thunderframe'),
 ('effect','effect_stormforged_static_surge'),
 ('icon','cosmetic:stormforged:portrait-tempest'),
 ('icon','cosmetic:stormforged:portrait-sentinel'),
 ('border','cosmetic:crimson-oath:oathguard'),
 ('effect','effect_crimson_oath_scarlet_reverence'),
 ('icon','cosmetic:crimson-oath:portrait-justicar'),
 ('icon','cosmetic:crimson-oath:portrait-knight')
 ) v(kind,id) loop
 field:=case k when 'border' then 'unlockedProfileBorderIds' when 'effect' then 'unlockedProfileEffectIds' else 'unlockedProfileIconIds' end;
 a:=jsonb_build_object(field,jsonb_build_array(id),'entitlements',jsonb_build_object('profile_cosmetics_tester_v1',true));
 if private.normal_preview_owned_id_v1(a,k,id) is distinct from id then raise exception 'owned tester denied: %',id;end if;
 if private.normal_preview_owned_id_v1(a-'entitlements',k,id) is not null then raise exception 'ordinary owned leaked: %',id;end if;
 if private.normal_preview_owned_id_v1(a-field,k,id) is not null then raise exception 'unowned tester leaked: %',id;end if;
 if private.normal_preview_owned_id_v1(jsonb_set(a,array[field],jsonb_build_object(id,true)),k,id) is not null then raise exception 'malformed ownership leaked: %',id;end if;
 if private.normal_preview_owned_id_v1(jsonb_set(a,'{entitlements,profile_cosmetics_tester_v1}','"true"'::jsonb),k,id) is not null then raise exception 'string entitlement leaked: %',id;end if;
 if private.normal_preview_owned_id_v1(a,case when k='border' then 'effect' else 'border' end,id) is not null then raise exception 'wrong slot leaked: %',id;end if;
 p:=jsonb_build_object('character',jsonb_build_object('classId','IRONWARDEN','profileIconId','class:IRONWARDEN'),'backgroundId','asterfall-night','visibility','guild','ultraLuxeAppearanceVerified',true,'collectionShowcase',jsonb_build_array(jsonb_build_object('kind','profile_icon','id',id),jsonb_build_object('kind','item','id','item_fixture')));
 if k='icon' then a:=a||jsonb_build_object('profileIconId',id);p:=jsonb_set(p,'{character,profileIconId}',to_jsonb(id));else p:=p||jsonb_build_object(case when k='border' then 'borderId' else 'effectId' end,id);end if;
 r:=private.normal_preview_project_v1(a,p);
 if (case k when 'icon' then r#>>'{character,profileIconId}' when 'border' then r->>'borderId' else r->>'effectId' end) is distinct from id then raise exception 'equipped preview denied: %',id;end if;
 if r->>'visibility'<>'guild' or r->'ultraLuxeAppearanceVerified'<>'true'::jsonb or jsonb_array_length(r->'collectionShowcase')<>1 or r#>>'{collectionShowcase,0,id}'<>'item_fixture' then raise exception 'projection damaged or collection leaked';end if;
 r:=private.normal_preview_project_v1(a-'entitlements',p);
 if (case k when 'icon' then r#>>'{character,profileIconId}' when 'border' then r->>'borderId' else r->>'effectId' end) is not distinct from id then raise exception 'ordinary projection leaked';end if;
 n:=n+9;
 end loop;
 if n<>288 then raise exception 'unexpected case count %',n;end if;
 if private.normal_preview_project_v1('{}',null) is not null then raise exception 'private null profile changed';end if;
 if private.normal_preview_owned_id_v1('{}','border','frame_gloamward') is distinct from 'frame_gloamward' then raise exception 'legacy frame changed';end if;
 if private.normal_preview_owned_id_v1('{"entitlements":{"profile_cosmetics_tester_v1":true},"unlockedProfileIconIds":["cosmetic:nightreaver:portrait-future"]}','icon','cosmetic:nightreaver:portrait-future') is not null then raise exception 'unregistered redesign leaked';end if;
 if exists(select 1 from pg_proc pr join pg_namespace s on s.oid=pr.pronamespace where s.nspname='private' and pr.proname like 'normal_preview_%' and (has_function_privilege('authenticated',pr.oid,'EXECUTE') or has_function_privilege('anon',pr.oid,'EXECUTE') or has_function_privilege('service_role',pr.oid,'EXECUTE'))) then raise exception 'helper permission leak';end if;
end $test$;
