-- REVIEW ONLY. No activation or forfeiture policy. Deferred rows are
-- reconciliation records, not claimable entitlements. Compose after fence/gate.
create table private.erasure_deferred_party_rewards_candidate(
 instance_id uuid not null references public.party_contract_instances_v16(id) on delete restrict,
 account_id uuid not null references auth.users(id) on delete restrict,
 reward_key text not null,reward_json jsonb not null,
 created_at timestamptz not null default clock_timestamp(),
 primary key(instance_id,account_id,reward_key)
);
alter table private.erasure_deferred_party_rewards_candidate enable row level security;
revoke all on private.erasure_deferred_party_rewards_candidate from public,anon,authenticated,service_role;
-- Completion already holds contract lock. Never wait for account locks.
-- Contention or missing gate aborts whole transaction rather than losing rewards.
create function private.erasure_party_reward_account_open_candidate(a uuid)
returns boolean language plpgsql volatile security invoker set search_path='' as $$
declare closed boolean;
begin
 perform 1 from private.account_erasure_serial_gate_candidate where account_id=a and lock_slot=0 for update nowait;
 if not found then raise exception 'ERASURE_REWARD_GATE_REQUIRED';end if;
 select fenced into closed from private.account_erasure_write_fence_candidate where account_id=a for update nowait;
 if not found or closed is null or not exists(select 1 from auth.users where id=a) then raise exception 'ERASURE_REWARD_GATE_REQUIRED';end if;
 return not closed;
exception when lock_not_available then raise exception 'ERASURE_REWARD_RETRY_REQUIRED';
end $$;
revoke all on function private.erasure_party_reward_account_open_candidate(uuid) from public,anon,authenticated,service_role;
do $patch$
declare p regprocedure; def text; anchor text; revised text;
begin
 p:=to_regprocedure('public.create_party_contract_rewards_v16(uuid,text,jsonb)');
 def:=pg_get_functiondef(p);
 if md5(def) is distinct from 'eae2cdf1d2ca28ed768ec88b3a68ee86' or not exists(select 1 from pg_proc x where x.oid=p and x.prosecdef and x.proowner='postgres'::regrole)
 or has_function_privilege('authenticated',p,'execute') or has_function_privilege('anon',p,'execute') or not has_function_privilege('service_role',p,'execute')
 then raise exception 'ERASURE_PARTY_FANOUT_DRIFT';end if;
 anchor:='  v_changed integer;';
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_PARTY_FANOUT_ANCHOR';end if;
 revised:=replace(def,anchor,'  v_changed integer:=0; v_rec record; v_added integer; v_open boolean; v_saved jsonb;');
 anchor:=$old$  insert into public.party_contract_reward_entitlements_v16(instance_id,account_id,reward_key,reward_json)
  select p_instance_id,mp.account_id,p_reward_key,p_reward_json
    from public.party_contract_member_progress_v16 mp
   where mp.instance_id=p_instance_id
     and mp.normalized_points >= v_instance.minimum_personal_points
  on conflict(instance_id,account_id,reward_key) do nothing;
  get diagnostics v_changed = row_count;$old$;
 if (length(revised)-length(replace(revised,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_PARTY_FANOUT_ANCHOR';end if;
 execute replace(revised,anchor,$new$  for v_rec in select mp.account_id from public.party_contract_member_progress_v16 mp
   where mp.instance_id=p_instance_id and mp.normalized_points>=v_instance.minimum_personal_points order by mp.account_id
  loop
   if exists(select 1 from public.party_contract_reward_entitlements_v16 e where e.instance_id=p_instance_id and e.account_id=v_rec.account_id and e.reward_key=p_reward_key) then
    if exists(select 1 from private.erasure_deferred_party_rewards_candidate d where d.instance_id=p_instance_id and d.account_id=v_rec.account_id and d.reward_key=p_reward_key) then raise exception 'ERASURE_REWARD_DUPLICATE_STATE';end if;
    continue;
   end if;
   v_open:=private.erasure_party_reward_account_open_candidate(v_rec.account_id);
   select d.reward_json into v_saved from private.erasure_deferred_party_rewards_candidate d where d.instance_id=p_instance_id and d.account_id=v_rec.account_id and d.reward_key=p_reward_key;
   if found then
    if v_saved is distinct from p_reward_json then raise exception 'ERASURE_REWARD_PAYLOAD_CONFLICT';end if;
    continue;
   end if;
   if v_open then
    insert into public.party_contract_reward_entitlements_v16(instance_id,account_id,reward_key,reward_json)
    values(p_instance_id,v_rec.account_id,p_reward_key,p_reward_json) on conflict(instance_id,account_id,reward_key) do nothing;
    get diagnostics v_added=row_count;v_changed:=v_changed+v_added;
   else
    insert into private.erasure_deferred_party_rewards_candidate(instance_id,account_id,reward_key,reward_json)
    values(p_instance_id,v_rec.account_id,p_reward_key,p_reward_json);
   end if;
  end loop;$new$);
end $patch$;
-- Retry original earned snapshot, never mutable progress or caller payload.
-- No automatic reopening of an erasure fence; permanent fences require review.
create function private.erasure_deliver_deferred_party_reward_candidate(i uuid,a uuid,k text)
returns boolean language plpgsql volatile security invoker set search_path='' as $$
declare d private.erasure_deferred_party_rewards_candidate%rowtype; actual jsonb;
begin
 if i is null or a is null or k is null then raise exception 'INVALID_DEFERRED_REWARD';end if;
 perform 1 from public.party_contract_instances_v16 where id=i and status='completed' for update nowait;
 if not found then raise exception 'ERASURE_REWARD_SOURCE_REQUIRED';end if;
 if not private.erasure_party_reward_account_open_candidate(a) then return false;end if;
 select * into d from private.erasure_deferred_party_rewards_candidate where instance_id=i and account_id=a and reward_key=k for update;
 if not found then return false;end if;
 insert into public.party_contract_reward_entitlements_v16(instance_id,account_id,reward_key,reward_json,created_at)
 values(i,a,k,d.reward_json,d.created_at) on conflict(instance_id,account_id,reward_key) do nothing;
 select reward_json into actual from public.party_contract_reward_entitlements_v16 where instance_id=i and account_id=a and reward_key=k;
 if actual is distinct from d.reward_json then raise exception 'ERASURE_REWARD_PAYLOAD_CONFLICT';end if;
 delete from private.erasure_deferred_party_rewards_candidate where instance_id=i and account_id=a and reward_key=k;
 return true;
exception when lock_not_available then raise exception 'ERASURE_REWARD_RETRY_REQUIRED';
end $$;
revoke all on function private.erasure_deliver_deferred_party_reward_candidate(uuid,uuid,text) from public,anon,authenticated,service_role;
