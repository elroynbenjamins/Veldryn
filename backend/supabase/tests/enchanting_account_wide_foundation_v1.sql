begin;
do $qa$
declare
 proc regprocedure;
 v_result jsonb;
 v_blocked boolean;
 v_message text;
 v_account uuid:='00000000-0000-0000-0000-0000000000a1';
 v_busy uuid:='00000000-0000-0000-0000-0000000000a2';
 v_char_a uuid:='00000000-0000-0000-0000-0000000000b1';
 v_char_b uuid:='00000000-0000-0000-0000-0000000000b2';
 v_cap bigint;
begin
 -- Schema and privilege shape ------------------------------------------------
 if to_regclass('public.account_enchanting_v1') is null then raise exception 'missing account_enchanting_v1';end if;
 if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relname='account_enchanting_v1' and c.relrowsecurity)
  then raise exception 'RLS missing on account_enchanting_v1';end if;
 foreach proc in array array[
   'public.enchanting_skill_level_from_xp_v1(bigint)'::regprocedure,
   'public.enchanting_migrate_account_server_v1(uuid,timestamp with time zone)'::regprocedure,
   'public.enchanting_acquire_owner_server_v1(uuid,uuid,timestamp with time zone)'::regprocedure,
   'public.enchanting_release_owner_server_v1(uuid,uuid,timestamp with time zone)'::regprocedure,
   'public.enchanting_sync_from_state_server_v1(uuid,timestamp with time zone)'::regprocedure,
   'public.enchanting_snapshot_server_v1(uuid)'::regprocedure
 ] loop
  if has_function_privilege('anon',proc,'EXECUTE') or has_function_privilege('authenticated',proc,'EXECUTE')
     or not has_function_privilege('service_role',proc,'EXECUTE')
   then raise exception 'RPC privilege drift %',proc;end if;
 end loop;

 -- Curve: the ordinary profession curve, not the Exploration multiplier curve.
 if public.enchanting_skill_level_from_xp_v1(0)<>1 then raise exception 'curve drift at 0';end if;
 if public.enchanting_skill_level_from_xp_v1(199)<>1 or public.enchanting_skill_level_from_xp_v1(200)<>2
  then raise exception 'curve drift at level 2 boundary';end if;
 v_cap:=public.enchanting_mastery_xp_v1();
 if public.enchanting_skill_level_from_xp_v1(v_cap)<>100 or public.enchanting_skill_level_from_xp_v1(v_cap-1)<>99
  then raise exception 'curve drift at mastery ceiling';end if;

 -- Faith's merge rule over two characters, plus the second legacy mirror ------
 select public.enchanting_migrate_account_server_v1(v_account,'2026-12-20T00:00:00Z') into v_result;
 if (v_result->>'alreadyMigrated')::boolean then raise exception 'first migration must not report alreadyMigrated';end if;
 -- char A: skills 1000, character mirror 2500 -> 2500. char B: skills 500 -> 500.
 if (v_result->>'xp')::bigint<>3000 then raise exception 'merge rule drift: % expected 3000',v_result->>'xp';end if;
 if (v_result->>'characters')::integer<>2 then raise exception 'character count drift';end if;
 if (v_result->>'level')::integer<>public.enchanting_skill_level_from_xp_v1(3000)
  then raise exception 'level is not recomputed from the merged sum';end if;

 -- Legacy rows stay untouched, including on the parked character.
 if (select state#>>'{skills,0,xp}' from public.online_game_states where account_id=v_account)<>'1000'
  then raise exception 'active character legacy mirror was rewritten';end if;
 if (select state#>>'{otherCharacters,0,skills,0,xp}' from public.online_game_states where account_id=v_account)<>'500'
  then raise exception 'parked character legacy mirror was rewritten';end if;

 -- The read-only client mirror is installed in the same transaction.
 if (select state#>'{account,enchantingProgress}' from public.online_game_states where account_id=v_account)
    <> jsonb_build_object('version',1,'accountId',v_account::text,'xp',3000)
  then raise exception 'client mirror drift';end if;

 -- Re-running is idempotent and never re-imports mirrors.
 select public.enchanting_migrate_account_server_v1(v_account,'2026-12-20T01:00:00Z') into v_result;
 if not (v_result->>'alreadyMigrated')::boolean or (v_result->>'xp')::bigint<>3000
  then raise exception 'second migration re-imported mirrors';end if;

 -- Unsettled in-flight Enchanting work blocks cutover ------------------------
 v_blocked:=false;
 begin perform public.enchanting_migrate_account_server_v1(v_busy,'2026-12-20T00:00:00Z');
 exception when others then v_blocked:=sqlerrm like 'ENCHANTING_UNSETTLED_WORK%';end;
 if not v_blocked then raise exception 'migration must block on an unclaimed gem job';end if;
 if exists(select 1 from public.account_enchanting_v1 where account_id=v_busy)
  then raise exception 'blocked migration must not install a row';end if;

 -- Ownership lock ------------------------------------------------------------
 perform public.enchanting_acquire_owner_server_v1(v_account,v_char_a,'2026-12-20T02:00:00Z');
 v_blocked:=false;
 begin perform public.enchanting_acquire_owner_server_v1(v_account,v_char_b,'2026-12-20T02:01:00Z');
 exception when others then v_blocked:=sqlerrm like 'ENCHANTING_LEDGER_BUSY%';end;
 if not v_blocked then raise exception 'a second character must not acquire the held ledger';end if;
 -- The holder re-acquires its own lock idempotently.
 perform public.enchanting_acquire_owner_server_v1(v_account,v_char_a,'2026-12-20T02:02:00Z');
 v_blocked:=false;
 begin perform public.enchanting_release_owner_server_v1(v_account,v_char_b,'2026-12-20T02:03:00Z');
 exception when others then v_blocked:=sqlerrm='ENCHANTING_LEDGER_NOT_HELD';end;
 if not v_blocked then raise exception 'a non-holder must not release the ledger';end if;
 perform public.enchanting_release_owner_server_v1(v_account,v_char_a,'2026-12-20T02:04:00Z');
 if (select owner_character_id from public.account_enchanting_v1 where account_id=v_account) is not null
  then raise exception 'release must clear the lock';end if;
 -- A character created after migration joins the ledger on first acquisition.
 perform public.enchanting_acquire_owner_server_v1(v_account,v_char_b,'2026-12-20T02:05:00Z');
 if not (select v_char_b=any(source_character_ids) from public.account_enchanting_v1 where account_id=v_account)
  then raise exception 'late character was not recorded on the ledger';end if;
 perform public.enchanting_release_owner_server_v1(v_account,v_char_b,'2026-12-20T02:06:00Z');

 -- Monotonic reconcile --------------------------------------------------------
 update public.online_game_states
 set state=jsonb_set(state,'{account,enchantingProgress,xp}','4000'::jsonb,true) where account_id=v_account;
 select public.enchanting_sync_from_state_server_v1(v_account,'2026-12-20T03:00:00Z') into v_result;
 if (v_result->>'xp')::bigint<>4000 then raise exception 'settled client XP was not accepted';end if;
 -- A stale or replayed save can never move the ledger backwards.
 update public.online_game_states
 set state=jsonb_set(state,'{account,enchantingProgress,xp}','10'::jsonb,true) where account_id=v_account;
 select public.enchanting_sync_from_state_server_v1(v_account,'2026-12-20T03:01:00Z') into v_result;
 if (v_result->>'xp')::bigint<>4000 then raise exception 'ledger moved backwards on a stale save';end if;
 if (select state#>>'{account,enchantingProgress,xp}' from public.online_game_states where account_id=v_account)<>'4000'
  then raise exception 'rejected client value was left in the mirror';end if;
 -- The mastery ceiling is never exceeded.
 update public.online_game_states
 set state=jsonb_set(state,'{account,enchantingProgress,xp}',to_jsonb(v_cap*10),true) where account_id=v_account;
 select public.enchanting_sync_from_state_server_v1(v_account,'2026-12-20T03:02:00Z') into v_result;
 if (v_result->>'xp')::bigint<>v_cap then raise exception 'ledger passed the mastery ceiling';end if;
 if (v_result->>'rejectedXp')::bigint<>v_cap*10-v_cap then raise exception 'rejected overflow was not reported';end if;

 -- A projection scoped to another account is refused.
 update public.online_game_states
 set state=jsonb_set(state,'{account,enchantingProgress,accountId}',to_jsonb(v_busy::text),true) where account_id=v_account;
 v_blocked:=false;
 begin perform public.enchanting_sync_from_state_server_v1(v_account,'2026-12-20T03:03:00Z');
 exception when others then v_blocked:=sqlerrm='ENCHANTING_PROJECTION_SCOPE_MISMATCH';end;
 if not v_blocked then raise exception 'a foreign-scoped mirror must be refused';end if;

 -- Snapshot --------------------------------------------------------------------
 select public.enchanting_snapshot_server_v1(v_busy) into v_result;
 if (v_result->>'migrated')::boolean then raise exception 'unmigrated account must report migrated=false';end if;
 select public.enchanting_snapshot_server_v1(v_account) into v_result;
 if not (v_result->>'migrated')::boolean or (v_result->>'xp')::bigint<>v_cap
  then raise exception 'snapshot drift';end if;

 v_message:='ok';
end $qa$;
select 'PASS: account-wide Enchanting merges once per character, locks one owner and never moves backwards' result;
rollback;
