-- Social identity is account-wide. Character names remain secondary metadata
-- and must never replace a chosen Social Name on account-level surfaces.

create or replace function public.social_player_search(p_query text,p_limit integer default 20)
returns table(account_id uuid,display_name text,character_name text,class_id text,level integer,profile_title text,relationship text)
language sql security definer set search_path=public as $$
  select pp.account_id,
    coalesce(nullif(pp.social_name,''),nullif(pp.display_name,''),'Adventurer'),
    c.name,c.class_id,c.level,c.profile_title,
    case when f.account_a is not null then 'friend'
      when outgoing.id is not null then 'outgoing_pending'
      when incoming.id is not null then 'incoming_pending'
      else 'none' end
  from public.player_profiles pp
  left join lateral(select name,class_id,level,profile_title from public.characters where account_id=pp.account_id order by (id=pp.active_character_id) desc,level desc,updated_at desc limit 1)c on true
  left join public.friendships f on f.account_a=least(auth.uid(),pp.account_id) and f.account_b=greatest(auth.uid(),pp.account_id)
  left join public.friend_requests outgoing on outgoing.requester_id=auth.uid() and outgoing.recipient_id=pp.account_id and outgoing.status='pending'
  left join public.friend_requests incoming on incoming.requester_id=pp.account_id and incoming.recipient_id=auth.uid() and incoming.status='pending'
  where auth.uid() is not null and pp.account_id<>auth.uid()
    and char_length(trim(p_query))>=2
    and coalesce(nullif(pp.social_name,''),nullif(pp.display_name,''),'Adventurer') ilike replace(replace(trim(p_query),'%',chr(92)||'%'),'_',chr(92)||'_')||'%' escape chr(92)
    and not exists(select 1 from public.player_blocks b where (b.blocker_id=auth.uid() and b.blocked_id=pp.account_id) or (b.blocker_id=pp.account_id and b.blocked_id=auth.uid()))
  order by coalesce(nullif(pp.social_name,''),nullif(pp.display_name,''),'Adventurer')
  limit least(greatest(coalesce(p_limit,20),1),20);
$$;

create or replace function public.friend_list()
returns table(account_id uuid,display_name text,character_name text,class_id text,level integer,profile_title text,friends_since timestamptz)
language sql security definer set search_path=public as $$
  select other.account_id,
    coalesce(nullif(pp.social_name,''),nullif(pp.display_name,''),'Adventurer'),
    c.name,c.class_id,c.level,c.profile_title,f.created_at
  from public.friendships f
  cross join lateral(values(case when f.account_a=auth.uid() then f.account_b else f.account_a end)) other(account_id)
  left join public.player_profiles pp on pp.account_id=other.account_id
  left join lateral(select name,class_id,level,profile_title from public.characters where account_id=other.account_id order by (id=pp.active_character_id) desc,level desc,updated_at desc limit 1)c on true
  where auth.uid() in(f.account_a,f.account_b)
  order by coalesce(nullif(pp.social_name,''),nullif(pp.display_name,''),'Adventurer');
$$;

create or replace function public.friend_request_list()
returns table(request_id uuid,account_id uuid,display_name text,direction text,created_at timestamptz)
language sql security definer set search_path=public as $$
  select r.id,
    case when r.requester_id=auth.uid() then r.recipient_id else r.requester_id end,
    coalesce(nullif(pp.social_name,''),nullif(pp.display_name,''),'Adventurer'),
    case when r.requester_id=auth.uid() then 'outgoing' else 'incoming' end,
    r.created_at
  from public.friend_requests r
  join public.player_profiles pp on pp.account_id=case when r.requester_id=auth.uid() then r.recipient_id else r.requester_id end
  where r.status='pending' and auth.uid() in(r.requester_id,r.recipient_id)
  order by r.created_at desc;
$$;

create or replace function public.blocked_player_list()
returns table(account_id uuid,display_name text,blocked_at timestamptz)
language sql security definer set search_path=public as $$
  select b.blocked_id,coalesce(nullif(pp.social_name,''),nullif(pp.display_name,''),'Adventurer'),b.created_at
  from public.player_blocks b
  left join public.player_profiles pp on pp.account_id=b.blocked_id
  where b.blocker_id=auth.uid()
  order by b.created_at desc;
$$;

create or replace function public.guild_roster(p_guild_id uuid)
returns table(account_id uuid,display_name text,role text,joined_at timestamptz)
language sql security definer set search_path=public as $$
  select gm.account_id,coalesce(nullif(pp.social_name,''),nullif(pp.display_name,''),'Adventurer'),gm.role,gm.joined_at
  from public.guild_members gm
  left join public.player_profiles pp on pp.account_id=gm.account_id
  where gm.guild_id=p_guild_id
  order by case gm.role when 'leader' then 0 when 'officer' then 1 else 2 end,gm.joined_at;
$$;

create or replace function public.guild_roster_with_activity_v1(p_guild_id uuid)
returns table(account_id uuid,display_name text,role text,joined_at timestamptz,last_active_at timestamptz)
language sql stable security definer set search_path='' as $$
 select gm.account_id,coalesce(nullif(pp.social_name,''),nullif(pp.display_name,''),'Adventurer')::text,
   gm.role::text,gm.joined_at,public.social_account_last_active_v1(gm.account_id,null::timestamptz)
 from public.guild_members gm left join public.player_profiles pp on pp.account_id=gm.account_id
 where gm.guild_id=p_guild_id and exists(select 1 from public.guild_members viewer where viewer.guild_id=p_guild_id and viewer.account_id=(select auth.uid()))
 order by case gm.role when 'leader' then 0 when 'officer' then 1 else 2 end,gm.joined_at;
$$;

-- Keep the in-chat online roster account-based as well; the character name is
-- still available from the active character fields for gameplay context.
create or replace function public.online_player_roster_v1()
returns jsonb language sql stable security definer set search_path='' as $function$
 with viewer as(select auth.uid() account_id),recent as(
  select p.account_id,max(p.last_seen_at) last_seen_at from public.player_presence_5m p
  where p.bucket_start>=now()-interval '10 minutes' and p.last_seen_at>=now()-interval '7 minutes' group by p.account_id
 ),eligible as(
  select r.account_id,coalesce(nullif(profile.social_name,''),nullif(profile.display_name,''),'Adventurer') sender_name,
    greatest(1,c.level) level,c.class_id,
    exists(select 1 from public.friendships f where (f.account_a=v.account_id and f.account_b=r.account_id) or (f.account_b=v.account_id and f.account_a=r.account_id)) is_friend,
    exists(select 1 from public.guild_members mine join public.guild_members theirs on theirs.guild_id=mine.guild_id where mine.account_id=v.account_id and theirs.account_id=r.account_id) is_guildmate
  from recent r cross join viewer v join public.player_profiles profile on profile.account_id=r.account_id
  join public.characters c on c.id=profile.active_character_id and c.account_id=r.account_id
  where v.account_id is not null and not exists(select 1 from public.player_blocks b where (b.blocker_id=v.account_id and b.blocked_id=r.account_id) or (b.blocker_id=r.account_id and b.blocked_id=v.account_id))
 ),page as(select * from eligible order by is_friend desc,is_guildmate desc,lower(sender_name),account_id limit 250)
 select jsonb_build_object('count',(select count(*) from eligible),'players',coalesce((select jsonb_agg(jsonb_build_object('account_id',p.account_id,'sender_name',p.sender_name,'level',p.level,'class_id',p.class_id,'is_friend',p.is_friend,'is_guildmate',p.is_guildmate) order by p.is_friend desc,p.is_guildmate desc,lower(p.sender_name),p.account_id) from page p),'[]'::jsonb));
$function$;
