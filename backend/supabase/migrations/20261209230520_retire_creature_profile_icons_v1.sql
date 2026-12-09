-- Review-only SQL: generate a numbered migration with the pinned Supabase CLI.
-- Coordinate deployment with updated gameplay Edge runtime and maintenance window.
begin;
-- BEGIN OWNERSHIP GUARD
create or replace function private.is_retired_profile_icon_v1(p_id text)
returns boolean language sql immutable set search_path=pg_catalog
as $$ select coalesce(p_id like 'creature:%' or p_id like 'companion:%' or p_id like 'pet:%' or p_id in ('event:pumpkin-piglet','event:harvest-guardian','event:spirit-lantern'),false) $$;
revoke all on function private.is_retired_profile_icon_v1(text) from public,anon,authenticated;
-- Preserve unrelated ownership checks and current function security/ACL.
do $patch$
declare
 v_def text:=pg_get_functiondef('private.profile_collection_owned_v43(jsonb,text,text)'::regprocedure);
 v_anchor text:='if p_state is null or p_id is null or p_id='''' then return false; end if;';
begin
 if position('p_kind=''profile_icon'' and private.is_retired_profile_icon_v1(p_id)' in v_def)=0 then
  if position(v_anchor in v_def)=0 then raise exception 'profile_collection_guard_drift';end if;
  execute replace(v_def,v_anchor,v_anchor||E'\n    if p_kind=''profile_icon'' and private.is_retired_profile_icon_v1(p_id) then return false;end if;');
 end if;
end $patch$;
-- END OWNERSHIP GUARD
do $patch$
declare
 v_def text:=pg_get_functiondef('public.profile_character_showcase_update_v2(uuid,text,text,text[],jsonb,text[],text[])'::regprocedure);
 v_anchor text:='if v_kind=''profile_icon'' then';
begin
 if position('private.is_retired_profile_icon_v1(v_id)' in v_def)=0 then
  if position(v_anchor in v_def)=0 then raise exception 'profile_showcase_guard_drift';end if;
  execute replace(v_def,v_anchor,v_anchor||E'\n   if private.is_retired_profile_icon_v1(v_id) then raise exception ''COLLECTION_NOT_OWNED'';end if;');
 end if;
end $patch$;
lock table public.online_game_states in share row exclusive mode;
with first_hero as (
 select distinct on (account_id) account_id,class_id from public.characters
 order by account_id,created_at asc nulls last,id
), src as (
 select g.account_id,g.revision,g.state,
 case when private.is_retired_profile_icon_v1(coalesce(g.state#>>'{account,profileIconId}',g.state#>>'{character,profileIconId}'))
 then 'class:'||coalesce(h.class_id,g.state#>>'{character,classId}','IRONWARDEN')
 else coalesce(g.state#>>'{account,profileIconId}',g.state#>>'{character,profileIconId}','class:'||coalesce(h.class_id,g.state#>>'{character,classId}','IRONWARDEN')) end as icon
 from public.online_game_states g left join first_hero h using(account_id)
 where jsonb_typeof(g.state->'character')='object' and (
 private.is_retired_profile_icon_v1(g.state#>>'{account,profileIconId}')
 or private.is_retired_profile_icon_v1(g.state#>>'{character,profileIconId}')
 or exists(select 1 from jsonb_array_elements(coalesce(g.state->'otherCharacters','[]')) x where private.is_retired_profile_icon_v1(x#>>'{character,profileIconId}'))
 or exists(select 1 from jsonb_array_elements_text(coalesce(g.state#>'{account,unlockedProfileIconIds}','[]')) x where private.is_retired_profile_icon_v1(x))
 )
), next as (
 select account_id,revision,jsonb_set(jsonb_set(jsonb_set(state,'{account}',coalesce(state->'account','{}')||jsonb_build_object('profileIconId',icon,'unlockedProfileIconIds',coalesce((select jsonb_agg(x order by ord) from jsonb_array_elements_text(coalesce(state#>'{account,unlockedProfileIconIds}','[]')) with ordinality as a(x,ord) where not private.is_retired_profile_icon_v1(x)),'[]'::jsonb))),'{character,profileIconId}',to_jsonb(icon),true),'{otherCharacters}',coalesce((select jsonb_agg(jsonb_set(x,'{character,profileIconId}',to_jsonb(icon),true) order by ord) from jsonb_array_elements(coalesce(state->'otherCharacters','[]')) with ordinality as a(x,ord)),'[]'::jsonb),true) as state from src
)
update public.online_game_states g set state=n.state,revision=g.revision+1,updated_at=statement_timestamp() from next n where g.account_id=n.account_id and g.revision=n.revision and g.state is distinct from n.state;
-- Remove retired profile-icon entries from both historical and current showcase
-- tables; preserve actual pet/companion showcase entries and other cosmetics.
update public.player_profile_extensions p set collection_showcase=coalesce((select jsonb_agg(x order by ord) from jsonb_array_elements(coalesce(p.collection_showcase,'[]')) with ordinality as a(x,ord) where not (x->>'kind'='profile_icon' and private.is_retired_profile_icon_v1(x->>'id'))),'[]'::jsonb)
where exists(select 1 from jsonb_array_elements(coalesce(p.collection_showcase,'[]')) x where x->>'kind'='profile_icon' and private.is_retired_profile_icon_v1(x->>'id'));
update public.character_profile_showcases_v1 p set collection_showcase=coalesce((select jsonb_agg(x order by ord) from jsonb_array_elements(coalesce(p.collection_showcase,'[]')) with ordinality as a(x,ord) where not (x->>'kind'='profile_icon' and private.is_retired_profile_icon_v1(x->>'id'))),'[]'::jsonb)
where exists(select 1 from jsonb_array_elements(coalesce(p.collection_showcase,'[]')) x where x->>'kind'='profile_icon' and private.is_retired_profile_icon_v1(x->>'id'));
commit;
