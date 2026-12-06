-- Manual account deletion. Run by the owner in the Supabase SQL editor of the project the
-- account lives in. Read docs/operations/account-deletion-manual-procedure.md first.
--
-- How to use:
--   1. Replace the all-zero UUID on the line marked PASTE with the account ID of the request.
--   2. Run the whole script once. It is one transaction: it either deletes the account
--      completely or stops with a message in CAPITALS and changes nothing.
--   3. If it stops, look the message up in the procedure document. Do not edit the checks out.
--
-- It refuses to run unless the account itself asked for deletion in the app and has not
-- withdrawn the request.
begin;
create temporary table deletion_target on commit drop as
 select '00000000-0000-0000-0000-000000000000'::uuid as id;   -- PASTE the account ID here

do $check$
declare
 v_id uuid := (select id from deletion_target);
begin
 if not exists(select 1 from auth.users where id=v_id) then
  raise exception 'ACCOUNT_NOT_FOUND';
 end if;
 if not exists(select 1 from private.online_account_deletion_requests_v1
   where account_id=v_id and status in ('pending_review','reviewing')) then
  raise exception 'NO_OPEN_DELETION_REQUEST';
 end if;
 -- Staff and operator accounts carry audit history that must not be deleted this way.
 if exists(select 1 from public.liveops_admin_users where account_id=v_id)
  or exists(select 1 from public.ops_support_cases where created_by=v_id or assigned_to=v_id)
  or exists(select 1 from public.ops_support_notes where created_by=v_id)
  or exists(select 1 from private.reward_gift_campaigns_v1 where actor_id=v_id)
  or exists(select 1 from public.ops_alerts where resolved_by=v_id or acknowledged_by=v_id)
  or exists(select 1 from public.ops_remote_config where updated_by=v_id)
  or exists(select 1 from public.ops_remote_config_revisions where actor_account_id=v_id)
  or exists(select 1 from public.ops_reset_definitions where updated_by=v_id) then
  raise exception 'STAFF_ACCOUNT';
 end if;
 -- A guild must not be left without an owner.
 if exists(select 1 from public.guilds where owner_account_id=v_id) then
  raise exception 'ACCOUNT_OWNS_A_GUILD';
 end if;
 -- A co-op run that other players are still playing must not disappear under them.
 if exists(select 1 from public.expedition_runs r
   where r.created_by=v_id and r.completed_at is null
     and exists(select 1 from public.expedition_run_members m
       where m.run_id=r.id and m.account_id is not null and m.account_id<>v_id)) then
  raise exception 'UNFINISHED_SHARED_COOP_RUN';
 end if;
end
$check$;

-- Finished co-op runs this account started with other players: hand the "started by" field
-- to another member, so the run and the other players' reward records are kept.
update public.expedition_runs r
set created_by=(select m.account_id from public.expedition_run_members m
  where m.run_id=r.id and m.account_id is not null
    and m.account_id<>(select id from deletion_target)
  order by m.joined_at, m.account_id limit 1)
where r.created_by=(select id from deletion_target)
  and exists(select 1 from public.expedition_run_members m
    where m.run_id=r.id and m.account_id is not null
      and m.account_id<>(select id from deletion_target));

-- Rows that would otherwise block the deletion.
delete from public.event_dungeon_completions_v1 where account_id=(select id from deletion_target);

-- Apple purchase records of this account (present once iOS purchases are hosted).
-- Children first; every statement is limited to this account.
do $apple$
declare
 v_id uuid := (select id from deletion_target);
begin
 if to_regclass('private.apple_account_bindings_candidate') is null then return; end if;
 delete from private.apple_subscription_snapshot_candidate where account_id=v_id;
 delete from private.apple_subscription_requests_candidate where account_id=v_id;
 delete from private.apple_notification_receipts_candidate where account_id=v_id;
 delete from private.apple_notification_tasks_candidate where notification_id in
  (select notification_id from private.apple_notification_inbox_candidate where account_id=v_id);
 delete from private.apple_notification_inbox_candidate where account_id=v_id;
 delete from private.apple_transactions_candidate where account_id=v_id;
 delete from private.apple_original_chains_candidate where account_id=v_id;
 delete from private.apple_commerce_projection_candidate where account_id=v_id;
 delete from private.apple_account_bindings_candidate where account_id=v_id;
 if to_regclass('private.account_erasure_serial_gate_candidate') is not null then
  delete from private.account_erasure_serial_gate_candidate where account_id=v_id;
 end if;
end
$apple$;

-- The account itself. Everything else that belongs to it is removed by the database
-- (cascade), including its sessions, sign-in identities and the deletion request.
delete from auth.users where id=(select id from deletion_target);

do $verify$
begin
 if exists(select 1 from auth.users where id=(select id from deletion_target)) then
  raise exception 'DELETE_DID_NOT_HAPPEN';
 end if;
end
$verify$;
commit;
