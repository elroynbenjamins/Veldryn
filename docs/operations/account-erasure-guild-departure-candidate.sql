-- REVIEW ONLY. Maintenance-only departure; no activation or disband.
-- Requires complete writer quiescence and reviewed guild/party lock graph.
-- Existing global recruitment trigger is not disabled.
create table private.erasure_guild_departure_receipts_candidate(
 account_id uuid primary key references private.account_erasure_jobs_candidate(account_id) on delete restrict,
 request_id uuid not null, guild_id uuid, successor_account_id uuid,
 action text not null check(action in ('no_membership','leave','transfer_then_leave')),
 check((action='no_membership')=(guild_id is null)),
 check((action='transfer_then_leave')=(successor_account_id is not null))
);
alter table private.erasure_guild_departure_receipts_candidate enable row level security;
revoke all on private.erasure_guild_departure_receipts_candidate from public,anon,authenticated,service_role;

create function private.erasure_depart_guild_candidate(a uuid,r uuid,v bigint,t uuid)
returns jsonb language plpgsql volatile security invoker
set search_path='' set row_security=off as $$
declare j private.account_erasure_jobs_candidate%rowtype;
 receipt private.erasure_guild_departure_receipts_candidate%rowtype;
 g public.guilds%rowtype; m public.guild_members%rowtype; nxt uuid; n bigint;
begin
 if a is null or r is null or v is null or t is null then raise exception 'INVALID_ERASURE_LEASE';end if;
 -- Maintenance exclusion only. Do not wait on conflicting live writers.
 lock table private.account_erasure_serial_gate_candidate,private.account_erasure_write_fence_candidate,
 private.online_account_deletion_requests_v1,private.account_erasure_jobs_candidate,
 public.guilds,public.guild_members,public.guild_invitations_v1,
 public.parties,public.party_members,public.recruitment_posts in share row exclusive mode nowait;
 perform 1 from private.account_erasure_serial_gate_candidate where account_id=a for update;
 if not found then raise exception 'ERASURE_GATE_MISSING';end if;
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for share;
 if not found then raise exception 'ERASURE_FENCE_REQUIRED';end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.state<>'leased' or j.step_index<>2 or j.revision is distinct from v
 or j.lease_token is distinct from t or j.lease_until<=clock_timestamp()
 then raise exception 'STALE_ERASURE_LEASE';end if;
 if not exists(select 1 from auth.users where id=a) then raise exception 'AUTH_ACCOUNT_REQUIRED';end if;
 if exists(select 1 from auth.sessions where user_id=a) then raise exception 'SESSIONS_STILL_PRESENT';end if;
 if (select count(distinct step_index) from private.account_erasure_evidence_candidate
 where account_id=a and request_id=r and step_index in (0,1)
 and decision in ('verified','verified_effect'))<>2 then raise exception 'ERASURE_PRIOR_PROOF_REQUIRED';end if;
 select * into receipt from private.erasure_guild_departure_receipts_candidate where account_id=a;
 if found then
  if receipt.request_id is distinct from r or exists(select 1 from public.guild_members where account_id=a)
  or exists(select 1 from public.guilds where owner_account_id=a) then raise exception 'ERASURE_GUILD_RECEIPT_CONFLICT';end if;
  return pg_catalog.jsonb_build_object('action',receipt.action,'replayed',true);
 end if;
 select count(*) into n from public.guild_members where account_id=a;
 if n>1 then raise exception 'ERASURE_GUILD_MEMBERSHIP_REVIEW';end if;
 if n=0 then
  if exists(select 1 from public.guilds where owner_account_id=a) then raise exception 'ERASURE_GUILD_OWNER_REVIEW';end if;
 else
  select * into strict m from public.guild_members where account_id=a;
  select * into g from public.guilds where id=m.guild_id for update;
  if not found or (select count(*) from public.guild_members where guild_id=g.id and role='leader')<>1
  or not exists(select 1 from public.guild_members where guild_id=g.id and account_id=g.owner_account_id and role='leader')
  or exists(select 1 from public.guilds where owner_account_id=a and id<>g.id)
  or m.role not in ('leader','officer','member') then raise exception 'ERASURE_GUILD_OWNER_REVIEW';end if;
  -- The existing statement trigger closes ALL invalid active posts.
  if exists(select 1 from public.recruitment_posts p where p.status='active'
  and p.owner_account_id is distinct from a and not public.recruitment_scope_valid_v16(p))
  then raise exception 'ERASURE_RECRUITMENT_REVIEW';end if;
  if m.role='leader' then
   select gm.account_id into nxt from public.guild_members gm
   join auth.users u on u.id=gm.account_id and not u.is_anonymous
   join private.account_erasure_serial_gate_candidate sg on sg.account_id=gm.account_id and sg.lock_slot=0
   join private.account_erasure_write_fence_candidate f on f.account_id=gm.account_id and not f.fenced
   where gm.guild_id=g.id and gm.account_id<>a and gm.role in ('officer','member')
   and gm.joined_at<=clock_timestamp()
   and public.social_account_last_active_v1(gm.account_id,gm.joined_at)>clock_timestamp()-interval '21 days'
   and not exists(select 1 from private.online_account_deletion_requests_v1 q where q.account_id=gm.account_id and q.status in ('pending_review','reviewing','erasure_blocked'))
   and not exists(select 1 from private.account_erasure_jobs_candidate x where x.account_id=gm.account_id)
   order by case gm.role when 'officer' then 0 else 1 end,gm.joined_at,gm.account_id limit 1;
   if nxt is null then raise exception 'ERASURE_GUILD_SUCCESSOR_REVIEW';end if;
   update public.guild_members set role='officer' where guild_id=g.id and account_id=a and role='leader';
   if not found then raise exception 'ERASURE_GUILD_LEADER_DRIFT';end if;
   update public.guild_members set role='leader' where guild_id=g.id and account_id=nxt and role in ('officer','member');
   if not found then raise exception 'ERASURE_GUILD_SUCCESSOR_DRIFT';end if;
   update public.guilds set owner_account_id=nxt where id=g.id and owner_account_id=a;
   if not found then raise exception 'ERASURE_GUILD_OWNER_DRIFT';end if;
  end if;
  delete from public.guild_members where guild_id=g.id and account_id=a;
  if not found then raise exception 'ERASURE_GUILD_MEMBER_DRIFT';end if;
 end if;
 update public.guild_invitations_v1 set status='cancelled',responded_at=clock_timestamp()
 where status='pending' and (inviter_account_id=a or recipient_account_id=a);
 update public.recruitment_posts set status='closed',closed_at=clock_timestamp()
 where owner_account_id=a and status='active' and post_type in ('looking_for_guild','guild_recruiting');
 if exists(select 1 from public.guilds where owner_account_id=a) or exists(select 1 from public.guild_members where account_id=a)
 then raise exception 'ERASURE_GUILD_OWNERSHIP_REMAINS';end if;
 insert into private.erasure_guild_departure_receipts_candidate(account_id,request_id,guild_id,successor_account_id,action)
 values(a,r,g.id,nxt,case when n=0 then 'no_membership' when nxt is null then 'leave' else 'transfer_then_leave' end) returning * into receipt;
 -- Existing history enum is manual/inactivity only; don't mislabel deletion.
 -- Receipt minimization and guild history policy require separate review.
 -- No advancement of the shared-state worker stage.
 return pg_catalog.jsonb_build_object('action',receipt.action,'replayed',false);
end $$;
revoke all on function private.erasure_depart_guild_candidate(uuid,uuid,bigint,uuid) from public,anon,authenticated,service_role;
