-- REVIEW ONLY. No Auth trigger, backfill, public RPC, scheduler or activation.
-- Compose after handoff and recipient guards. Trusted provisioning must run
-- before exposing the new account to guarded incoming/background operations.
-- Existing account backfill must be separately authorized and writer-drained.
create function private.erasure_provision_account_candidate(a uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' set row_security=off as $$
declare closed boolean;
begin
 if a is null or not exists(select 1 from auth.users where id=a) then raise exception 'ACCOUNT_REQUIRED';end if;
 -- Gate-first protocol. Handoff marker is checked by the existing gate hook
 -- both before insertion and after acquiring the lock.
 if exists(select 1 from private.account_erasure_handoff_candidate where account_id=a) then raise exception 'ACCOUNT_WRITE_FENCED';end if;
 perform private.account_erasure_serial_gate_begin_candidate(a);
 -- Never overwrite a fence. If any erasure job or active review exists,
 -- abort the transaction (including any newly created gate).
 insert into private.account_erasure_write_fence_candidate(account_id) values(a) on conflict(account_id) do nothing;
 select fenced into closed from private.account_erasure_write_fence_candidate where account_id=a for update;
 if not found or closed is distinct from false
 or exists(select 1 from private.account_erasure_handoff_candidate where account_id=a)
 or exists(select 1 from private.account_erasure_jobs_candidate where account_id=a)
 or exists(select 1 from private.online_account_deletion_requests_v1 where account_id=a and status in ('reviewing','erasure_blocked'))
 then raise exception 'ACCOUNT_WRITE_FENCED';end if;
 return jsonb_build_object('provisioned',true);
end $$;
revoke all on function private.erasure_provision_account_candidate(uuid) from public,anon,authenticated,service_role;

-- Count-only cutover readiness check. No real account identifiers returned.
create function private.erasure_provisioning_coverage_candidate()
returns jsonb language sql stable security invoker set search_path='' set row_security=off as $$
select jsonb_build_object(
 'eligibleAccounts',count(*) filter(where eligible),
 'eligibleMissingGate',count(*) filter(where eligible and not has_gate),
 'eligibleMissingFence',count(*) filter(where eligible and not has_fence),
 'eligibleClosedFence',count(*) filter(where eligible and closed),
 'handoffWithGate',count(*) filter(where handoff and has_gate))
from (select not exists(select 1 from private.account_erasure_jobs_candidate j where j.account_id=u.id)
 and h.account_id is null and not exists(select 1 from private.online_account_deletion_requests_v1 q where q.account_id=u.id and q.status in ('reviewing','erasure_blocked')) as eligible,
 g.account_id is not null as has_gate,f.account_id is not null as has_fence,coalesce(f.fenced,false) as closed,h.account_id is not null as handoff
 from auth.users u left join private.account_erasure_serial_gate_candidate g on g.account_id=u.id
 left join private.account_erasure_write_fence_candidate f on f.account_id=u.id
 left join private.account_erasure_handoff_candidate h on h.account_id=u.id) s
$$;
revoke all on function private.erasure_provisioning_coverage_candidate() from public,anon,authenticated,service_role;

-- Exact definition pins; preserve decline/replay and original permission checks.
do $patch$
declare r record; p regprocedure; def text; anchor text; pos integer;
begin
 for r in select * from (values
 ('public.respond_guild_invitation_v1(uuid,boolean)','2e926d420e15a8ba11f1d167e6ce4b4e','if public.party_social_blocked_v16(v_invite.inviter_account_id) then raise exception ''player_unavailable'';end if;','v_invite.inviter_account_id'),
 ('public.respond_party_invitation_v1(uuid,boolean,uuid)','d64eb34324bd5a423e7f21e8d038334d','if public.party_social_blocked_v16(v_invite.inviter_account_id) then raise exception ''player_unavailable'';end if;','v_invite.inviter_account_id'),
 ('public.respond_guild_invite(uuid,uuid,boolean)','ed5585542242e85ef864d605e2e16adf','if exists(select 1 from public.guild_members where account_id=v_uid) then raise exception ''already_in_guild''; end if;','v_inv.invited_by_account_id'),
 ('public.respond_guild_application(uuid,boolean)','da4dd701fc2b9ee97970afcdb3aa431c','if exists(select 1 from public.guild_members where account_id=v_app.account_id) then raise exception ''applicant_already_in_guild''; end if;','v_app.account_id'),
 ('public.review_guild_application(uuid,boolean)','d126fbbe6e91f190e7feb1b965715bae','if not p_accept then update public.guild_applications set status=''declined'' where id=v_app.id; return ''declined''; end if;','v_app.account_id')
 ) q(signature,hash,anchor,counterparty)
 loop
 p:=to_regprocedure(r.signature);
 def:=pg_get_functiondef(p);
 if md5(def) is distinct from r.hash or not exists(select 1 from pg_proc x where x.oid=p and x.prosecdef and x.proowner='postgres'::regrole)
 or has_function_privilege('anon',p,'execute') or not has_function_privilege('authenticated',p,'execute') or not has_function_privilege('service_role',p,'execute') then raise exception 'ERASURE_ACCEPT_RPC_DRIFT %',r.signature;end if;
 def:=replace(def,chr(13)||chr(10),chr(10));
 -- Legacy respond_guild_application lacks a null-actor check. Guard at
 -- body start before locking or modifying application state.
 pos:=strpos(def,chr(10)||'begin'||chr(10));
 if pos=0 then raise exception 'ERASURE_ACCEPT_BODY_DRIFT';end if;
 def:=substr(def,1,pos+6)||' if not private.erasure_client_write_allowed_candidate(v_uid) then raise exception ''ERASURE_ACTOR_SESSION_DENIED'';end if;'||chr(10)||substr(def,pos+7);
 if (length(def)-length(replace(def,r.anchor,'')))/length(r.anchor)<>1 then raise exception 'ERASURE_ACCEPT_ANCHOR %',r.signature;end if;
 execute replace(def,r.anchor,r.anchor||chr(10)||' perform private.erasure_require_social_recipient_open_candidate('||r.counterparty||');');
 end loop;
end $patch$;
