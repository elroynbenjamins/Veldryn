-- Guild boss contribution scores and Guild Bank activity names.
-- Read-only additions: no table, policy or grant is widened.
--  * guild_pve_board_v1 gains contributorScores (top 50 guildmates by damage,
--    named the same way as the guild roster).
--  * guild_bank_snapshot_server_v1 names the member behind each ledger row and
--    merges per-member Guild Project gold claims into one row per project.
begin;

create or replace function public.guild_pve_board_v1() returns jsonb language plpgsql security definer set search_path=public as $$
declare uid uuid:=auth.uid();gid uuid;v_guild_level integer;result jsonb;
begin
 if uid is null then raise exception 'AUTH_REQUIRED';end if;
 select guild_id into gid from public.guild_members where account_id=uid limit 1 for share;if gid is null then return '[]'::jsonb;end if;
 perform public.ensure_guild_pve_v1(gid,now());select level into v_guild_level from public.guilds where id=gid;perform public.settle_guild_pve_attempts_v3(gid,now());
 select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'kind',e.kind,'name',e.name,'eventId',e.event_id,'startsAt',e.starts_at,'endsAt',e.ends_at,'claimEndsAt',e.claim_ends_at,'maxHp',e.max_hp,'damage',e.damage,'rosterSize',e.roster_size,'personalCap',e.personal_cap,'dailyCap',e.daily_cap,'eligible',exists(select 1 from public.guild_pve_roster_v2 where encounter_id=e.id and account_id=uid),'guildLevel',coalesce(v_guild_level,1),'requiredGuildLevel',case when e.kind='event' then 1 else 3 end,'requiredCharacterLevel',case when e.kind='event' then 10 else 1 end,'characterLevel',coalesce((select level from public.characters where account_id=uid order by updated_at desc limit 1),0),'dailyUsed',0,'attemptCap',public.guild_pve_attempt_cap_v3(e.starts_at,e.ends_at),'attemptsUsed',coalesce((select count(*) from public.guild_pve_attempts_v3 a where a.encounter_id=e.id and a.account_id=uid),0),'pendingAttempts',coalesce((select count(*) from public.guild_pve_attempts_v3 a where a.encounter_id=e.id and a.account_id=uid and a.resolved_at is null),0),'nextAttemptResolvesAt',(select resolves_at from public.guild_pve_attempts_v3 a where a.encounter_id=e.id and a.account_id=uid and a.resolved_at is null order by attempt_number limit 1),'lastAttemptDamage',(select damage from public.guild_pve_attempts_v3 a where a.encounter_id=e.id and a.account_id=uid and a.resolved_at is not null order by attempt_number desc limit 1),'lastAttemptCharacterDamage',(select character_damage from public.guild_pve_attempts_v3 a where a.encounter_id=e.id and a.account_id=uid and a.resolved_at is not null order by attempt_number desc limit 1),'lastAttemptCompanionDamage',(select companion_damage from public.guild_pve_attempts_v3 a where a.encounter_id=e.id and a.account_id=uid and a.resolved_at is not null order by attempt_number desc limit 1),'lastAttemptCompanionId',(select companion_id from public.guild_pve_attempts_v3 a where a.encounter_id=e.id and a.account_id=uid and a.resolved_at is not null order by attempt_number desc limit 1),'personalDamage',coalesce((select damage from public.guild_pve_members_v1 where encounter_id=e.id and account_id=uid),0),'allowanceUsed',coalesce((select sum(m.damage) from public.guild_pve_members_v1 m join public.guild_pve_encounters_v1 x on x.id=m.encounter_id where m.account_id=uid and x.scope_key=e.scope_key),0),'contributors',(select count(*) from public.guild_pve_members_v1 where encounter_id=e.id),'contributorScores',coalesce((select jsonb_agg(jsonb_build_object('name',coalesce(nullif(pp.social_name,''),nullif(pp.display_name,''),'Adventurer'),'damage',m.damage,'mine',m.account_id=uid) order by m.damage desc,m.account_id) from (select account_id,damage from public.guild_pve_members_v1 where encounter_id=e.id and damage>0 order by damage desc,account_id limit 50) m left join public.player_profiles pp on pp.account_id=m.account_id),'[]'::jsonb),'claimed',coalesce((select jsonb_agg(milestone) from public.guild_pve_claims_v1 where account_id=uid and scope_key=e.scope_key),'[]'::jsonb)) order by e.starts_at desc,e.kind),'[]'::jsonb) into result from public.guild_pve_encounters_v1 e where e.guild_id=gid and e.claim_ends_at>now() and (e.kind='weekly' or exists(select 1 from public.visible_live_events() v where v.event_id=e.event_id and v.starts_at=e.starts_at));
 return result;
end $$;

create or replace function public.guild_bank_snapshot_server_v1(p_account_id uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare v_gid uuid;
begin
 select guild_id into v_gid from public.guild_members where account_id=p_account_id;
 if v_gid is null then raise exception 'guild_membership_required';end if;
 return jsonb_build_object(
  'balances',coalesce((select jsonb_agg(jsonb_build_object('resourceId',b.resource_id,'amount',b.amount) order by b.resource_id)
    from public.guild_bank_balances b where b.guild_id=v_gid and b.amount>0),'[]'::jsonb),
  'activity',coalesce((select jsonb_agg(jsonb_build_object(
      'kind',a.kind,'resourceId',a.resource_id,'amount',a.amount,'templateId',a.template_id,
      'mine',a.mine,'actorName',a.actor_name,'memberCount',a.member_count,'createdAt',a.created_at
     ) order by a.last_id desc)
    from (
     -- Each member's project claim is its own ledger row; one project reads as one entry.
     select g.kind,g.resource_id,sum(g.amount)::bigint as amount,max(g.template_id) as template_id,
       bool_or(g.account_id=p_account_id) as mine,count(distinct g.account_id)::integer as member_count,
       case when count(distinct g.account_id)=1 then max(coalesce(nullif(pp.social_name,''),nullif(pp.display_name,''),'Adventurer')) end as actor_name,
       max(g.created_at) as created_at,max(g.id) as last_id
     from (
      select l.*,case when l.kind='project_reward' then 'p:'||l.request_key||':'||l.resource_id else 'r:'||l.id::text end as grp
      from public.guild_bank_ledger l where l.guild_id=v_gid order by l.id desc limit 200
     ) g left join public.player_profiles pp on pp.account_id=g.account_id
     group by g.grp,g.kind,g.resource_id
     order by max(g.id) desc limit 20
    ) a),'[]'::jsonb)
 );
end $$;
revoke all on function public.guild_bank_snapshot_server_v1(uuid) from public,anon,authenticated;
grant execute on function public.guild_bank_snapshot_server_v1(uuid) to service_role;

revoke all on function public.guild_pve_board_v1() from public,anon;
grant execute on function public.guild_pve_board_v1() to authenticated;

commit;
