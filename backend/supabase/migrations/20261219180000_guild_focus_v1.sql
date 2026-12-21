-- Guild focus: a leader or officer pins one Guild Skill rank or Construction
-- upgrade for the guild to fund. Only the pointer is stored; material totals
-- stay with the Guild Bank / Construction / Skill reads that already own them.
begin;

create table if not exists public.guild_focus_v1(
 guild_id uuid primary key references public.guilds(id) on delete cascade,
 target_kind text not null check(target_kind in('construction','skill')),
 target_id text not null check(length(target_id) between 1 and 80),
 set_by uuid references auth.users(id) on delete set null,
 set_at timestamptz not null default now()
);
alter table public.guild_focus_v1 enable row level security;
revoke all on public.guild_focus_v1 from public,anon,authenticated;

create or replace function public.guild_focus_target_label_v1(p_kind text,p_target text)
returns text language sql immutable set search_path='' as $label$
 select case
  when p_kind='skill' then null
  when p_target ~ '^construction_[a-z_]+_[0-9]+$' then
   'Guild '||initcap(replace(regexp_replace(p_target,'^construction_([a-z_]+)_[0-9]+$','\1'),'_',' '))||' '||
   coalesce((array['I','II','III','IV','V','VI','VII','VIII','IX','X'])[(regexp_replace(p_target,'^.*_([0-9]+)$','\1'))::int],regexp_replace(p_target,'^.*_([0-9]+)$','\1'))
  else initcap(replace(p_target,'_',' ')) end;
$label$;
revoke all on function public.guild_focus_target_label_v1(text,text) from public,anon,authenticated;

create or replace function public.guild_focus_v1()
returns jsonb language plpgsql stable security definer set search_path='' as $read$
declare v_uid uuid:=auth.uid();v_gid uuid;v_role text;v_focus public.guild_focus_v1;
begin
 if v_uid is null then raise exception 'AUTH_REQUIRED';end if;
 select guild_id,role into v_gid,v_role from public.guild_members where account_id=v_uid limit 1;
 if v_gid is null then return null;end if;
 select * into v_focus from public.guild_focus_v1 where guild_id=v_gid;
 return jsonb_build_object(
  'canManage',v_role in('leader','officer'),
  'focus',case when v_focus.guild_id is null then null else jsonb_build_object(
   'kind',v_focus.target_kind,'targetId',v_focus.target_id,'setAt',v_focus.set_at,
   'setByName',(select coalesce(nullif(pp.social_name,''),nullif(pp.display_name,''),'Adventurer') from public.player_profiles pp where pp.account_id=v_focus.set_by),
   'setByRole',(select role from public.guild_members where guild_id=v_gid and account_id=v_focus.set_by)
  ) end);
end $read$;
revoke all on function public.guild_focus_v1() from public,anon;
grant execute on function public.guild_focus_v1() to authenticated;

create or replace function public.set_guild_focus_v1(p_kind text,p_target text)
returns jsonb language plpgsql security definer set search_path='' as $set$
declare v_uid uuid:=auth.uid();v_gid uuid;v_role text;v_label text;v_name text;v_previous public.guild_focus_v1;v_level integer;
begin
 if v_uid is null then raise exception 'AUTH_REQUIRED';end if;
 select guild_id,role into v_gid,v_role from public.guild_members where account_id=v_uid limit 1 for update;
 if v_gid is null then raise exception 'guild_membership_required';end if;
 if v_role not in('leader','officer') then raise exception 'guild_focus_officer_required';end if;
 if p_kind='construction' then
  -- Only a project the guild can actually fund may be pinned. The donation
  -- paths refuse disabled and level-locked templates, so pinning one would have
  -- the Herald ask members to donate to something the Bank then rejects.
  select level into v_level from public.guilds where id=v_gid;
  if not exists(select 1 from public.guild_construction_templates
   where template_id=p_target and enabled and required_guild_level<=coalesce(v_level,0)) then raise exception 'guild_focus_target_unknown';end if;
  v_label:=public.guild_focus_target_label_v1(p_kind,p_target);
 elsif p_kind='skill' then
  select label into v_label from public.guild_skill_catalogue_v1 where skill_id=p_target and is_released;
  if v_label is null then raise exception 'guild_focus_target_unknown';end if;
 else raise exception 'guild_focus_target_unknown';end if;
 select * into v_previous from public.guild_focus_v1 where guild_id=v_gid for update;
 insert into public.guild_focus_v1(guild_id,target_kind,target_id,set_by,set_at) values(v_gid,p_kind,p_target,v_uid,now())
 on conflict(guild_id) do update set target_kind=excluded.target_kind,target_id=excluded.target_id,set_by=excluded.set_by,set_at=excluded.set_at;
 -- Re-pinning the same target refreshes the pin without a second Herald notice.
 -- One Herald notice per real change, at most every 2 minutes, so swapping targets can't flood chat.
 if (v_previous.guild_id is null or v_previous.target_kind<>p_kind or v_previous.target_id<>p_target)
  and (v_previous.guild_id is null or v_previous.set_at<now()-interval '2 minutes') then
  select coalesce(nullif(social_name,''),nullif(display_name,''),'An officer') into v_name from public.player_profiles where account_id=v_uid;
  perform public.guild_chat_post_system_event_v1(v_gid,'focus:'||v_gid||':'||floor(extract(epoch from clock_timestamp())*1000)::bigint,
   left(coalesce(v_name,'An officer'),40)||' set the guild focus: '||left(v_label,80)||'. Donate to the Guild Bank to fund it.');
 end if;
 return public.guild_focus_v1();
end $set$;
revoke all on function public.set_guild_focus_v1(text,text) from public,anon;
grant execute on function public.set_guild_focus_v1(text,text) to authenticated;

create or replace function public.clear_guild_focus_v1()
returns jsonb language plpgsql security definer set search_path='' as $clear$
declare v_uid uuid:=auth.uid();v_gid uuid;v_role text;
begin
 if v_uid is null then raise exception 'AUTH_REQUIRED';end if;
 select guild_id,role into v_gid,v_role from public.guild_members where account_id=v_uid limit 1;
 if v_gid is null then raise exception 'guild_membership_required';end if;
 if v_role not in('leader','officer') then raise exception 'guild_focus_officer_required';end if;
 delete from public.guild_focus_v1 where guild_id=v_gid;
 return public.guild_focus_v1();
end $clear$;
revoke all on function public.clear_guild_focus_v1() from public,anon;
grant execute on function public.clear_guild_focus_v1() to authenticated;

commit;
