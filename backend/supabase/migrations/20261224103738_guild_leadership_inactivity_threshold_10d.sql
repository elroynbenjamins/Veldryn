-- Lower guild leadership inactivity threshold from 21 days to 10 days.
begin;

create or replace function public.reconcile_guild_leadership_v1(p_guild_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
 v_guild public.guilds%rowtype;v_leader_account uuid;v_leader_joined timestamptz;v_leader_last timestamptz;
 v_next_account uuid;v_next_role text;v_next_last timestamptz;
begin
 select * into v_guild from public.guilds g where g.id=p_guild_id for update;
 if not found then return jsonb_build_object('changed',false,'reason','guild_not_found');end if;
 select gm.account_id,gm.joined_at into v_leader_account,v_leader_joined
 from public.guild_members gm where gm.guild_id=p_guild_id and gm.role='leader'
 order by gm.joined_at,gm.account_id limit 1;
 if v_leader_account is null then return jsonb_build_object('changed',false,'reason','leader_missing');end if;
 if v_guild.owner_account_id is distinct from v_leader_account then
  update public.guilds set owner_account_id=v_leader_account where id=p_guild_id;
 end if;
 v_leader_last:=public.social_account_last_active_v1(v_leader_account,v_leader_joined);
 if v_leader_last>clock_timestamp()-interval '10 days' then
  return jsonb_build_object('changed',false,'reason','leader_active','leaderAccountId',v_leader_account,'leaderLastActiveAt',v_leader_last);
 end if;

 select candidate.account_id,candidate.role,candidate.last_active
 into v_next_account,v_next_role,v_next_last
 from (
  select gm.account_id,gm.role,gm.joined_at,
         public.social_account_last_active_v1(gm.account_id,gm.joined_at) last_active
  from public.guild_members gm
  where gm.guild_id=p_guild_id
    and gm.account_id<>v_leader_account
    and gm.role in('officer','member')
 ) candidate
 where candidate.last_active>clock_timestamp()-interval '10 days'
 order by case candidate.role when 'officer' then 0 else 1 end,candidate.joined_at,candidate.account_id
 limit 1;

 if v_next_account is null then
  return jsonb_build_object('changed',false,'reason','no_active_successor','leaderAccountId',v_leader_account,'leaderLastActiveAt',v_leader_last);
 end if;

 update public.guild_members set role='officer'
  where guild_id=p_guild_id and account_id=v_leader_account and role='leader';
 update public.guild_members set role='leader'
  where guild_id=p_guild_id and account_id=v_next_account;
 update public.guilds set owner_account_id=v_next_account where id=p_guild_id;
 insert into public.guild_leadership_history_v1(guild_id,previous_account_id,next_account_id,reason)
 values(p_guild_id,v_leader_account,v_next_account,'inactivity');
 return jsonb_build_object('changed',true,'reason','inactivity','previousAccountId',v_leader_account,'leaderAccountId',v_next_account,'successorPreviousRole',v_next_role,'leaderLastActiveAt',v_next_last);
end
$$;

create or replace function public.guild_leadership_status_v1()
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
 v_uid uuid:=auth.uid();v_gid uuid;v_result jsonb;v_leader uuid;v_leader_joined timestamptz;v_last timestamptz;v_name text;
 v_candidate uuid;v_candidate_name text;v_candidate_role text;v_candidate_last timestamptz;
begin
 if v_uid is null then raise exception 'authentication_required';end if;
 select gm.guild_id into v_gid from public.guild_members gm where gm.account_id=v_uid limit 1;
 if v_gid is null then return null;end if;
 perform public.reconcile_guild_leadership_v1(v_gid);
 select gm.account_id,gm.joined_at,coalesce(nullif(pp.display_name,''),'Adventurer')
  into v_leader,v_leader_joined,v_name
  from public.guild_members gm left join public.player_profiles pp on pp.account_id=gm.account_id
  where gm.guild_id=v_gid and gm.role='leader' limit 1;
 if v_leader is null then return jsonb_build_object('guildId',v_gid,'leaderMissing',true,'thresholdDays',10);end if;
 v_last:=public.social_account_last_active_v1(v_leader,v_leader_joined);
 select c.account_id,coalesce(nullif(pp.display_name,''),'Adventurer'),c.role,c.last_active
 into v_candidate,v_candidate_name,v_candidate_role,v_candidate_last
 from (
  select gm.account_id,gm.role,gm.joined_at,public.social_account_last_active_v1(gm.account_id,gm.joined_at) last_active
  from public.guild_members gm where gm.guild_id=v_gid and gm.account_id<>v_leader
 ) c left join public.player_profiles pp on pp.account_id=c.account_id
 where c.last_active>clock_timestamp()-interval '10 days'
 order by case c.role when 'officer' then 0 when 'member' then 1 else 2 end,c.joined_at,c.account_id
 limit 1;
 return jsonb_build_object(
  'guildId',v_gid,'leaderAccountId',v_leader,'leaderName',v_name,'leaderLastActiveAt',v_last,
  'inactiveDays',greatest(0,floor(extract(epoch from(clock_timestamp()-v_last))/86400)::integer),
  'thresholdDays',10,'eligibleForSuccession',v_last<=clock_timestamp()-interval '10 days' and v_candidate is not null,
  'successorAccountId',v_candidate,'successorName',v_candidate_name,'successorRole',v_candidate_role,'successorLastActiveAt',v_candidate_last
 );
end
$$;

comment on function public.guild_leadership_status_v1() is 'Guild leader inactivity status using a 10-day server-authoritative activity threshold.';
comment on function public.reconcile_guild_leadership_v1(uuid) is 'Transfers 10-day inactive Guild leadership to oldest active Officer, else oldest active Member.';

commit;
