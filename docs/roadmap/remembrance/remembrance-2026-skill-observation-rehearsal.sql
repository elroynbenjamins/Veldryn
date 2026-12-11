do $$declare a uuid:='00000000-0000-4000-8000-000000025599';m jsonb;n bigint;begin
 perform private.chronicle_seed_skill_2026();
 n:=private.chronicle_seed_skill_2026();if n<>0 then raise exception 'duplicate seed';end if;
 insert into auth.users(id,created_at,raw_app_meta_data) values(a,clock_timestamp(),'{}');
 insert into public.online_game_states(account_id,state,revision) values(a,'{"character":{"id":"a","classId":"BASTION"},"skills":[{"skillId":"mining","xp":200}],"otherCharacters":[],"account":{}}',1);
 select metrics into strict m from private.remembrance_2026_skill_observations where account_id=a;
 if m is distinct from '{"highestSkillLevel":2,"totalSkillLevels":3}'::jsonb then raise exception 'skill trigger mismatch: %',m;end if;
 update public.online_game_states set state=jsonb_set(state,'{skills,0,xp}','0'),revision=2 where account_id=a;
 if (select metrics->>'totalSkillLevels' from private.remembrance_2026_skill_observations where account_id=a) is distinct from '2' then raise exception 'skill update missing';end if;
 if has_table_privilege('authenticated','private.remembrance_2026_skill_observations','SELECT') then raise exception 'skill ACL leak';end if;
 if exists(select 1 from private.remembrance_2026_skill_errors) then raise exception 'skill diagnostics';end if;
end$$;rollback;