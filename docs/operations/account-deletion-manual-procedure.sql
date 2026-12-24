-- Manual account deletion. Run by the owner in the Supabase SQL editor of the project the
-- account lives in. Read docs/operations/account-deletion-manual-procedure.md first.
--
-- How to use:
--   1. Replace both all-zero UUIDs on the line marked PASTE with the account ID and current request ID.
--   2. Run the whole script once. It is one transaction: it either deletes the account
--      completely or stops with a message in CAPITALS and changes nothing.
--   3. If it stops, look the message up in the procedure document. Do not edit the checks out.
--
-- It refuses to run unless the account itself asked for deletion in the app and has not
-- withdrawn the request.
begin;
set local lock_timeout='3s';
set local statement_timeout='60s';
set local row_security=off;
create temporary table deletion_target on commit drop as
 select '00000000-0000-0000-0000-000000000000'::uuid as id,
        '00000000-0000-0000-0000-000000000000'::uuid as request_id; -- PASTE both IDs here

do $check$
declare
 v_id uuid := (select id from deletion_target);
 v_request uuid := (select request_id from deletion_target);
 v_row private.online_account_deletion_requests_v1%rowtype;
begin
 if not exists(select 1 from auth.users where id=v_id) then
  raise exception 'ACCOUNT_NOT_FOUND';
 end if;
 -- Hold the same serialization gate used by Apple commerce before touching
 -- the request or purchase records. Missing gate helper is acceptable only on
 -- a database without the Apple commerce schema.
 if to_regprocedure('private.account_erasure_serial_gate_begin_candidate(uuid)') is not null then
  perform private.account_erasure_serial_gate_begin_candidate(v_id);
 elsif to_regclass('private.apple_account_bindings_candidate') is not null then
  raise exception 'APPLE_SERIAL_GATE_MISSING';
 end if;
 -- A stale operator selection must not delete an account whose owner has
 -- withdrawn and submitted a different request. Hold the row until commit.
 select * into v_row from private.online_account_deletion_requests_v1
  where account_id=v_id for update;
 if not found or v_row.status<>'pending_review' then
  raise exception 'NO_OPEN_DELETION_REQUEST';
 end if;
 if v_row.request_id is distinct from v_request then raise exception 'REQUEST_CHANGED'; end if;
 if v_row.requested_at>clock_timestamp()-interval '7 days' then
  raise exception 'WITHDRAWAL_WINDOW_ACTIVE';
 end if;
 -- Never bypass the provider-specific revocation workflow or a separate
 -- erasure job. StoreKit purchases alone do not constitute an Apple login.
 if exists(select 1 from auth.identities where user_id=v_id and provider='apple') then
  raise exception 'APPLE_AUTH_REVOCATION_REQUIRED';
 end if;
 if to_regclass('private.account_erasure_jobs_candidate') is not null then
  if exists(select 1 from private.account_erasure_jobs_candidate where account_id=v_id) then
   raise exception 'ERASURE_JOB_EXISTS';
  end if;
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
 -- Transition only after all guards succeed; a rollback restores pending status.
 update private.online_account_deletion_requests_v1 set status='reviewing',updated_at=clock_timestamp()
  where account_id=v_id and request_id=v_request;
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

-- Guild membership has no FK to Auth, so deleting the Auth user is insufficient.
-- The owner guard above excludes guild leaders; never remove another member.
-- Explicitly remove the account-owned settings and profile rows that also lack that FK.
-- Run during a maintenance window with gameplay writes quiesced; NOWAIT on these
-- relations stops instead of competing with an active writer.
lock table public.guild_members,public.account_settings,public.device_settings,public.character_profile_showcases_v1 in share row exclusive mode nowait;
delete from public.guild_members where account_id=(select id from deletion_target);
delete from public.account_settings where account_id=(select id from deletion_target);
delete from public.device_settings where account_id=(select id from deletion_target);
delete from public.character_profile_showcases_v1 where account_id=(select id from deletion_target);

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

-- World Boss records of this account (present once World Bosses are hosted). They live in their own schema
-- and carry no link to the sign-in record, so nothing removes them by itself: the Sigil wallet, the ranking rows
-- (which show a character name), fight replays, frozen parties, undelivered rewards and the per-event record.
-- Damage already dealt to a boss stays in the boss's health total; that number names nobody.
-- world-boss:begin
do $world_boss$
declare
 v_id uuid := (select id from deletion_target);
begin
 if to_regnamespace('world_boss_v110') is null then return; end if;
 delete from world_boss_v110.grants where account_id=v_id;
 delete from world_boss_v110.replays where account_id=v_id;
 delete from world_boss_v110.rankings where account_id=v_id;
 delete from world_boss_v110.rosters where account_id=v_id;
 delete from world_boss_v110.accounts where account_id=v_id;
 delete from world_boss_v110.wallets where account_id=v_id;
end
$world_boss$;
-- world-boss:end

-- Player Market records of this account (present once the Market is hosted). What other players bought from it and have
-- not claimed yet is put into their storage first, because they paid for it. The account's own listings, unclaimed goods
-- and trade history are removed. It stops with MARKET_BUYER_STORAGE_FULL when a buyer has no free slot at all, and with
-- market_disabled while the Market's emergency stop is on and a buyer is still waiting for goods.
-- player-market:begin
do $player_market$
begin
 if to_regprocedure('private.market_erase_account_v24(uuid)') is null then return; end if;
 perform private.market_erase_account_v24((select id from deletion_target));
end
$player_market$;
-- player-market:end

-- The account itself. Everything else that belongs to it is removed by the database
-- (cascade), including its sessions, sign-in identities and the deletion request.
delete from auth.users where id=(select id from deletion_target);

-- Verify rather than assume that all account references cascaded. The catalog scan
-- is read-only and deliberately fails closed on unreviewed residuals. Do NOT
-- automatically delete arbitrary shared, financial, or security records.
do $verify$
declare
 v_id uuid := (select id from deletion_target);
 r record; has_match boolean;
begin
 if exists(select 1 from auth.users where id=v_id) then
  raise exception 'DELETE_DID_NOT_HAPPEN';
 end if;
 if exists(select 1 from auth.sessions where user_id=v_id) or exists(select 1 from auth.identities where user_id=v_id) then
  raise exception 'AUTH_REFERENCE_REMAINS';
 end if;
 if exists(select 1 from pg_constraint k where k.contype='f' and k.confrelid='auth.users'::regclass
  and (cardinality(k.conkey)<>1 or cardinality(k.confkey)<>1 or k.confkey[1]<>(select attnum from pg_attribute where attrelid='auth.users'::regclass and attname='id'))) then
  raise exception 'UNSUPPORTED_AUTH_FK';
 end if;
 for r in
  select distinct n.nspname schema_name,c.relname table_name,a.attname column_name
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  join pg_attribute a on a.attrelid=c.oid
  where c.relkind in ('r','p') and a.attnum>0 and not a.attisdropped
  and (exists(select 1 from pg_constraint k where k.contype='f' and k.confrelid='auth.users'::regclass and k.conrelid=c.oid and a.attnum=any(k.conkey))
   or (n.nspname in ('public','private','world_boss_v110') and a.atttypid='uuid'::regtype and a.attname ~ '(account_id|user_id|owner_id)$'))
  order by 1,2,3
 loop
  execute format('select exists(select 1 from only %I.%I where %I=$1)',r.schema_name,r.table_name,r.column_name) into has_match using v_id;
  if has_match then raise exception 'RESIDUAL_ACCOUNT_REFERENCE: %.%.%',r.schema_name,r.table_name,r.column_name;end if;
 end loop;
 if exists(select 1 from storage.objects where owner=v_id or owner_id=v_id::text) then
  raise exception 'STORAGE_REFERENCE_REMAINS';
 end if;
end
$verify$;
commit;
