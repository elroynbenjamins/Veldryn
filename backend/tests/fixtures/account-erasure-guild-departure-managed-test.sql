-- Isolated staging schema clone, rollback only; candidate must be schema-remapped.
create schema erasure_guild_app;
create schema erasure_guild_private;
create schema erasure_guild_auth;
create table erasure_guild_auth.users(id uuid primary key,is_anonymous boolean not null default false);
create table erasure_guild_auth.sessions(user_id uuid not null);
create table erasure_guild_private.account_erasure_serial_gate_candidate(account_id uuid primary key,lock_slot smallint not null default 0);
create table erasure_guild_private.account_erasure_write_fence_candidate(account_id uuid primary key,fenced boolean not null);
create table erasure_guild_private.online_account_deletion_requests_v1(account_id uuid primary key,status text not null);
create table erasure_guild_private.account_erasure_jobs_candidate(account_id uuid primary key,request_id uuid not null,state text not null,step_index integer not null,revision bigint not null,lease_token uuid,lease_until timestamptz);
create table erasure_guild_private.account_erasure_evidence_candidate(account_id uuid,request_id uuid,step_index integer,decision text);
create table erasure_guild_app.guilds (like public.guilds including defaults including constraints including indexes);
create table erasure_guild_app.guild_members (like public.guild_members including defaults including constraints including indexes);
create table erasure_guild_app.guild_invitations_v1 (like public.guild_invitations_v1 including defaults including constraints including indexes);
create table erasure_guild_app.guild_bank_balances (like public.guild_bank_balances including defaults including constraints including indexes);
create table erasure_guild_app.guild_winter_hearth_2026_projects (like public.guild_winter_hearth_2026_projects including defaults including constraints including indexes);
create table erasure_guild_app.guild_winter_hearth_2026_donations (like public.guild_winter_hearth_2026_donations including defaults including constraints including indexes);
create table erasure_guild_app.parties (like public.parties including defaults including constraints including indexes);
create table erasure_guild_app.party_members (like public.party_members including defaults including constraints including indexes);
create table erasure_guild_app.recruitment_posts (like public.recruitment_posts including defaults including constraints including indexes);
create function erasure_guild_app.social_account_last_active_v1(a uuid,f timestamptz) returns timestamptz language sql stable as $$ select f $$;
create function erasure_guild_app.recruitment_scope_valid_v16(p erasure_guild_app.recruitment_posts) returns boolean language sql stable set search_path='' as $$
select case p.post_type
 when 'looking_for_party' then not exists(select 1 from erasure_guild_app.party_members m where m.account_id=p.owner_account_id and m.left_at is null)
 when 'party_recruiting' then exists(select 1 from erasure_guild_app.parties a where a.id=p.party_id and a.status<>'disbanded' and a.leader_account_id=p.owner_account_id)
 when 'looking_for_guild' then not exists(select 1 from erasure_guild_app.guild_members m where m.account_id=p.owner_account_id)
 when 'guild_recruiting' then exists(select 1 from erasure_guild_app.guild_members m where m.guild_id=p.guild_id and m.account_id=p.owner_account_id and m.role in ('leader','officer'))
 else false end $$;
create function erasure_guild_app.reconcile_recruitment_v16() returns trigger language plpgsql set search_path='' as $$ begin
 update erasure_guild_app.recruitment_posts p set status='closed',closed_at=now()
 where p.status='active' and not erasure_guild_app.recruitment_scope_valid_v16(p);return null;end $$;
create trigger reconcile_guild_recruitment_v16 after insert or delete or update on erasure_guild_app.guild_members for each statement execute function erasure_guild_app.reconcile_recruitment_v16();

-- INSERT schema-remapped candidate here before test body
do $test$
declare a uuid:='d38e0000-1212-4c33-9abc-000000000141'; b uuid:='d38e0000-1212-4c33-9abc-000000000142'; c uuid:='d38e0000-1212-4c33-9abc-000000000143'; d uuid:='d38e0000-1212-4c33-9abc-000000000144'; g uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); t uuid:=gen_random_uuid(); j jsonb; denied boolean:=false; before_g jsonb;
begin
 insert into erasure_guild_auth.users(id) values(a),(b),(c),(d);
 insert into erasure_guild_private.account_erasure_serial_gate_candidate(account_id) values(a),(b),(c);
 insert into erasure_guild_private.account_erasure_write_fence_candidate values(a,true),(b,false),(c,false);
 insert into erasure_guild_private.account_erasure_jobs_candidate values(a,r,'leased',2,5,t,clock_timestamp()+interval '60 seconds');
 insert into erasure_guild_private.account_erasure_evidence_candidate values(a,r,0,'verified'),(a,r,1,'verified');
 insert into erasure_guild_app.guilds(id,name,owner_account_id,xp) values(g,'Synthetic Guild',a,1200);
 insert into erasure_guild_app.guild_members(guild_id,account_id,role,contribution_xp,joined_at) values(g,a,'leader',100,now()-interval '4 days'),(g,b,'officer',200,now()-interval '3 days'),(g,c,'member',300,now()-interval '5 days');
 insert into erasure_guild_app.guild_bank_balances(guild_id,resource_id,amount) values(g,'gold',500);
 insert into erasure_guild_app.guild_winter_hearth_2026_projects(guild_id,logs,lights) values(g,1250,100);
 insert into erasure_guild_app.guild_winter_hearth_2026_donations(account_id,request_key,guild_id,item_id,track,quantity,week_start,receipt) values(a,'synthetic-a',g,'logs','logs',250,current_date,'{}'),(b,'synthetic-b',g,'logs','logs',250,current_date,'{}');
 insert into erasure_guild_app.guild_invitations_v1(guild_id,inviter_account_id,recipient_account_id) values(g,a,c),(g,b,d);
 select to_jsonb(x)-'owner_account_id' into before_g from erasure_guild_app.guilds x where id=g;
 insert into erasure_guild_auth.sessions values(a);
 begin perform erasure_guild_private.erasure_depart_guild_candidate(a,r,5,t);exception when raise_exception then denied:=sqlerrm='SESSIONS_STILL_PRESENT';end;
 if not denied then raise exception 'SESSION_BYPASS';end if;
 delete from erasure_guild_auth.sessions where user_id=a;
 denied:=false;begin perform erasure_guild_private.erasure_depart_guild_candidate(a,r,4,t);exception when raise_exception then denied:=sqlerrm='STALE_ERASURE_LEASE';end;
 if not denied then raise exception 'LEASE_BYPASS';end if;
 insert into erasure_guild_private.online_account_deletion_requests_v1 values(b,'pending_review'),(c,'pending_review');
 denied:=false;begin perform erasure_guild_private.erasure_depart_guild_candidate(a,r,5,t);exception when raise_exception then denied:=sqlerrm='ERASURE_GUILD_SUCCESSOR_REVIEW';end;
 if not denied or (select owner_account_id from erasure_guild_app.guilds where id=g)<>a then raise exception 'SUCCESSOR_BYPASS';end if;
 delete from erasure_guild_private.online_account_deletion_requests_v1 where account_id in(b,c);
 j:=erasure_guild_private.erasure_depart_guild_candidate(a,r,5,t);
 if j->>'action'<>'transfer_then_leave' or (select owner_account_id from erasure_guild_app.guilds where id=g)<>b or (select count(*) from erasure_guild_app.guild_members where guild_id=g and role='leader')<>1 or exists(select 1 from erasure_guild_app.guild_members where account_id=a) then raise exception 'TRANSFER';end if;
 if (select to_jsonb(x)-'owner_account_id' from erasure_guild_app.guilds x where id=g) is distinct from before_g or (select amount from erasure_guild_app.guild_bank_balances where guild_id=g and resource_id='gold')<>500 or (select logs from erasure_guild_app.guild_winter_hearth_2026_projects where guild_id=g)<>1250 or (select lights from erasure_guild_app.guild_winter_hearth_2026_projects where guild_id=g)<>100 or (select count(*) from erasure_guild_app.guild_winter_hearth_2026_donations where guild_id=g)<>2 or (select sum(contribution_xp) from erasure_guild_app.guild_members where guild_id=g)<>500 then raise exception 'SHARED_PROGRESS_CHANGED';end if;
 if (select status from erasure_guild_app.guild_invitations_v1 where guild_id=g and inviter_account_id=a)<>'cancelled' or (select status from erasure_guild_app.guild_invitations_v1 where guild_id=g and inviter_account_id=b)<>'pending' then raise exception 'INVITES';end if;
 if erasure_guild_private.erasure_depart_guild_candidate(a,r,5,t)->>'replayed'<>'true' then raise exception 'REPLAY';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,'erasure_guild_private.erasure_depart_guild_candidate(uuid,uuid,bigint,uuid)','EXECUTE')) then raise exception 'ACL';end if;
end $test$;
select true as assertions_passed;
