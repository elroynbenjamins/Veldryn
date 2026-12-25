begin;
-- Account claim ownership is distinct from mutable save counters. No claim,
-- payout, journal record or profile selection is rewritten by this migration.
create or replace function private.profile_claimed_achievements_v2(p_account uuid,p_selected text[] default null)
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',c.achievement_id,'name',c.name,'category',c.category,'points',c.points) order by c.achievement_id),'[]'::jsonb)
 from public.achievement_claims a join public.achievement_catalog c using(achievement_id)
 where a.account_id=p_account and (p_selected is null or c.achievement_id=any(p_selected))
 and exists(select 1 from auth.users u where u.id=p_account and u.is_anonymous is false);
$$;
revoke all on function private.profile_claimed_achievements_v2(uuid,text[]) from public,anon,authenticated;

create or replace function private.profile_achievement_earned_v2(p_account uuid,p_journal jsonb,p_id text)
returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_typeof(p_journal->'unlockedAchievements')='object' and (p_journal->'unlockedAchievements') ? p_id,false)
 or exists(select 1 from public.achievement_claims a join public.achievement_catalog c using(achievement_id) join auth.users u on u.id=a.account_id
          where a.account_id=p_account and a.achievement_id=p_id and u.is_anonymous is false);
$$;
revoke all on function private.profile_achievement_earned_v2(uuid,jsonb,text) from public,anon,authenticated;

create or replace function private.profile_achievement_visible_ids_v2(p_account uuid,p_journal jsonb,p_selected text[])
returns text[] language sql stable security invoker set search_path='' as $$
 select coalesce(array_agg(id order by ord),'{}'::text[]) from (
  select id,min(ord) ord from unnest(coalesce(p_selected,'{}'::text[])) with ordinality s(id,ord)
  where id is not null and private.profile_achievement_earned_v2(p_account,p_journal,id) group by id order by min(ord) limit 3
 ) selected;
$$;
revoke all on function private.profile_achievement_visible_ids_v2(uuid,jsonb,text[]) from public,anon,authenticated;

-- Patch only exact expressions in existing functions so audience checks and
-- legacy signatures/grants remain identical. Abort on unexpected drift.
do $migration$
declare n text; old text; new text; body text; sig regprocedure;
begin
 foreach n in array array['profile_extension_update_v43(text,boolean,uuid,text,text,text,text[],jsonb,text[],text[])','profile_character_showcase_update_v2(uuid,text,text,text[],jsonb,text[],text[])']
 loop
  sig:=('public.'||n)::regprocedure; body:=pg_get_functiondef(sig);
  old:=$x$v_journal is null or not coalesce(v_journal->'unlockedAchievements','{}'::jsonb) ? v_id$x$;
  new:=$x$not private.profile_achievement_earned_v2(v_uid,v_journal,v_id)$x$;
  if (length(body)-length(replace(body,old,'')))/length(old)<>1 then raise exception 'Unexpected writer definition: %',n;end if;
  execute replace(body,old,new);
 end loop;
 sig:='public.profile_extension_self_v43()'::regprocedure;body:=pg_get_functiondef(sig);
 old:=$x$'achievementShowcaseIds',v_row.achievement_showcase_ids,$x$;
 new:=$x$'achievementShowcaseIds',v_row.achievement_showcase_ids,'claimedAchievementEntries',private.profile_claimed_achievements_v2(v_uid,null),$x$;
 if (length(body)-length(replace(body,old,'')))/length(old)<>1 then raise exception 'Unexpected self profile definition';end if;
 execute replace(body,old,new);

 sig:='public.profile_public_v43(uuid)'::regprocedure;body:=pg_get_functiondef(sig);
 old:=$x$'achievementShowcaseIds',coalesce(v_ext.achievement_showcase_ids,'{}'::text[]),$x$;
 new:=$x$'achievementShowcaseIds',private.profile_achievement_visible_ids_v2(p_target_account_id,v_journal,v_ext.achievement_showcase_ids),
    'claimedAchievementEntries',private.profile_claimed_achievements_v2(p_target_account_id,private.profile_achievement_visible_ids_v2(p_target_account_id,v_journal,v_ext.achievement_showcase_ids)),$x$;
 if (length(body)-length(replace(body,old,'')))/length(old)<>1 then raise exception 'Unexpected public profile definition';end if;
 execute replace(body,old,new);

 sig:='public.profile_character_public_v1(uuid,uuid)'::regprocedure;body:=pg_get_functiondef(sig);
 old:=$x$'achievementShowcaseIds',case when v_has_slots then to_jsonb(v_slots.achievement_showcase_ids)
    when v_primary then coalesce(v_base->'achievementShowcaseIds','[]'::jsonb) else '[]'::jsonb end,$x$;
 new:=$x$'achievementShowcaseIds',private.profile_achievement_visible_ids_v2(p_target_account_id,v_journal,
    case when v_has_slots then v_slots.achievement_showcase_ids when v_primary then array(select jsonb_array_elements_text(v_base->'achievementShowcaseIds')) else '{}'::text[] end),
  'claimedAchievementEntries',private.profile_claimed_achievements_v2(p_target_account_id,
    private.profile_achievement_visible_ids_v2(p_target_account_id,v_journal,
    case when v_has_slots then v_slots.achievement_showcase_ids when v_primary then array(select jsonb_array_elements_text(v_base->'achievementShowcaseIds')) else '{}'::text[] end)),$x$;
 if (length(body)-length(replace(body,old,'')))/length(old)<>1 then raise exception 'Unexpected character profile definition';end if;
 execute replace(body,old,new);
end
$migration$;
commit;
