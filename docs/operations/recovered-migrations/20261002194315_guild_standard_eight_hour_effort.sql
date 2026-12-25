-- RECOVERED PRODUCTION HISTORY — REVIEW ONLY. DO NOT REPLAY.
-- Source: supabase_migrations.schema_migrations, production version 20261002194315.
-- Original recorded SQL follows unchanged.
begin;
-- One standard balance: eight credited hours per recently active member.
-- Snapshot the last 14 days of activity/new membership when the week starts.
-- No runtime legacy-balance branches. Offline intervals retain earned-day attribution.
insert into public.guild_project_definitions(template_id,version,definition_json,config_hash) values
('guild_weekly_shared_effort',2,'{"name":"United for Veldryn","description":"Hunt or gather together. Standard target: 8 eligible hours per active member, with a group discount of 2% per 5 members above 5 (maximum 10%), fixed when the week starts. Online and offline progress earn 20 effort per minute, up to 9,600 effort per earned UTC day. Completion awards 200 Hall progress and qualifying members can claim 500 Gold.","minGuildLevel":1,"guildHallProgress":200,"goldReward":500,"standardHoursPerMember":8,"dailyEffortCap":9600,"pointsPerHour":1200,"groupDiscountPerMember":0.004,"groupDiscountStartsAfter":5,"maxGroupDiscount":0.10}','shared-effort-eight-hours-v2') on conflict do nothing;
alter table public.guild_project_effort_days_v1 drop constraint guild_project_effort_days_v1_credited_ms_check;
alter table public.guild_project_effort_days_v1 add constraint guild_project_effort_days_v1_credited_ms_check check(credited_ms between 0 and 28800000);
create or replace function public.ensure_guild_weekly_project_v2(p_guild uuid,p_now timestamptz) returns void
language plpgsql security definer set search_path=public as $$
declare s timestamptz:=date_trunc('week',p_now at time zone 'UTC') at time zone 'UTC';p uuid;n integer;d jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended('guild-project:'||p_guild,0));
 update guild_project_instances set status='expired' where guild_id=p_guild and status='active' and ends_at<=p_now;
 if exists(select 1 from guild_project_instances where guild_id=p_guild and (cycle_key='weekly:'||to_char(s at time zone 'UTC','YYYY-MM-DD') or status='active')) then return;end if;
 perform 1 from guild_members where guild_id=p_guild for share;
 select count(*) into n from guild_members gm where gm.guild_id=p_guild and (gm.joined_at>=p_now-interval '14 days' or exists(select 1 from online_game_states gs where gs.account_id=gm.account_id and gs.updated_at>=p_now-interval '14 days'));
 if n=0 then return;end if;
 select definition_json into d from guild_project_definitions where template_id='guild_weekly_shared_effort' and version=2;
 insert into guild_project_instances(guild_id,template_id,definition_version,definition_snapshot,config_hash,kind,focus,slot_index,cycle_key,started_at,ends_at,active_member_snapshot,target_points,minimum_meaningful_contributors,meaningful_contributor_threshold,personal_reward_threshold,single_account_completion_share_cap,mixed_minimum_fraction)
 values(p_guild,'guild_weekly_shared_effort',2,d,'shared-effort-eight-hours-v2','weekly_campaign','mixed',1,'weekly:'||to_char(s at time zone 'UTC','YYYY-MM-DD'),s,s+interval '7 days',n,ceil(n*9600*(1-least(0.10,greatest(0,n-5)*0.004)))::bigint,greatest(1,ceil(n*.2)),250,300,case when n=1 then 1 else .5 end,0) returning id into p;
 insert into guild_project_member_progress(project_instance_id,account_id,was_member_at_start,joined_at_snapshot)
 select p,account_id,true,greatest(joined_at,s) from guild_members where guild_id=p_guild;
end $$;
revoke all on function public.ensure_guild_weekly_project_v2(uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.ensure_guild_weekly_project_v2(uuid,timestamptz) to service_role;
create or replace function public.credit_guild_project_effort_v2(p_account uuid,p_guild uuid,p_effort jsonb,p_now timestamptz) returns void
language plpgsql security definer set search_path=public as $$
declare p record;m record;a jsonb;s timestamptz;t timestamptz;day_start timestamptz;day_end timestamptz;j timestamptz;b bigint;c bigint;points bigint;combat bigint;skills bigint;allowed bigint;binding uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended('party-account:'||p_account,0));
 perform ensure_guild_weekly_project_v2(p_guild,p_now);
 select joined_at into j from guild_members where account_id=p_account and guild_id=p_guild for share;
 if not found then return;end if;
 for p in select * from guild_project_instances where guild_id=p_guild and template_id='guild_weekly_shared_effort' and status in('active','expired','completed') and ends_at+interval '7 days'>p_now order by id for update loop
 select * into m from guild_project_member_progress where project_instance_id=p.id and account_id=p_account;
 if not found then continue;end if;
 combat:=0;skills:=0;
 for a in select * from jsonb_array_elements(p_effort) loop
 if a->>'kind' not in('combat','skilling') or jsonb_typeof(a->'startsAtMs') is distinct from 'number' or jsonb_typeof(a->'endsAtMs') is distinct from 'number' then continue;end if;
 s:=greatest(to_timestamp((a->>'startsAtMs')::numeric/1000),p.started_at,m.joined_at_snapshot,j);
 t:=least(to_timestamp((a->>'endsAtMs')::numeric/1000),p.ends_at,p_now);
 if t<=s then continue;end if;
 insert into guild_project_cycle_bindings(cycle_key,account_id,guild_id,bound_at,points_at_bind) values(p.cycle_key,p_account,p_guild,p_now,1) on conflict do nothing;
 select guild_id into binding from guild_project_cycle_bindings where cycle_key=p.cycle_key and account_id=p_account;
 if binding<>p_guild then continue;end if;
 while s<t loop
 day_start:=date_trunc('day',s at time zone 'UTC') at time zone 'UTC';day_end:=least(t,day_start+interval '1 day');
 insert into guild_project_effort_days_v1 values(p.id,p_account,(day_start at time zone 'UTC')::date,0) on conflict do nothing;
 select credited_ms into b from guild_project_effort_days_v1 where project_id=p.id and account_id=p_account and earned_day=(day_start at time zone 'UTC')::date for update;
 c:=least(28800000,b+floor(extract(epoch from day_end-s)*1000));points:=floor(c/3000.0)-floor(b/3000.0);
 update guild_project_effort_days_v1 set credited_ms=c where project_id=p.id and account_id=p_account and earned_day=(day_start at time zone 'UTC')::date;
 if a->>'kind'='combat' then combat:=combat+points;else skills:=skills+points;end if;s:=day_end;
 end loop;
 end loop;
 points:=combat+skills;
 if points=0 then continue;end if;
 allowed:=greatest(0,least(points,ceil(p.target_points*p.single_account_completion_share_cap)-m.completion_points));
 update guild_project_member_progress set raw_points=raw_points+points,completion_points=completion_points+allowed,combat_points=combat_points+combat,skilling_points=skilling_points+skills,first_contribution_at=coalesce(first_contribution_at,p_now),last_contribution_at=p_now where project_instance_id=p.id and account_id=p_account;
 update guild_project_instances set completion_points=completion_points+allowed,combat_points=combat_points+combat,skilling_points=skilling_points+skills,meaningful_contributors=(select count(*) from guild_project_member_progress where project_instance_id=p.id and raw_points>=250) where id=p.id;
 update guild_project_instances set status='completed',completed_at=p_now,completion_snapshot=jsonb_build_object('hallProgress',200,'gold',500) where id=p.id and status<>'completed' and completion_points>=target_points and meaningful_contributors>=minimum_meaningful_contributors;
 end loop;
end $$;
revoke all on function public.credit_guild_project_effort_v2(uuid,uuid,jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.credit_guild_project_effort_v2(uuid,uuid,jsonb,timestamptz) to service_role;
commit
