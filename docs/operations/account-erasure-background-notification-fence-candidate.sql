-- REVIEW ONLY. No scheduler activation or external dispatch.
-- Requires preprovisioned fence rows and recipient guard. Unavailable
-- accounts are skipped, not marked delivered or canceled. Reconciliation
-- of already-submitted network requests and old outbox rows is separate.
create function private.erasure_background_account_open_candidate(a uuid)
returns boolean language plpgsql volatile security invoker set search_path='' as $$
begin
 begin
  perform private.erasure_require_social_recipient_open_candidate(a);
  return true;
 exception when raise_exception then
  if sqlerrm='player_unavailable' then return false;end if;
  raise;
 end;
end $$;
revoke all on function private.erasure_background_account_open_candidate(uuid) from public,anon,authenticated,service_role;
do $patch$
declare r record; p regprocedure; def text;
begin
 for r in select * from (values
 ('private.enqueue_afk_reminders_v1(timestamp with time zone)','513fcdbb1a65e274cf8606b23cca4597','from eligible e on conflict','from eligible e where private.erasure_background_account_open_candidate(e.account_id) on conflict'),
 ('private.enqueue_dungeon_reminders_v1(timestamp with time zone)','39f62102e0abaa9c83ed2187b097730b','where effective_charges>0 and weekly_remaining>0','where effective_charges>0 and weekly_remaining>0 and private.erasure_background_account_open_candidate(account_id)'),
 ('private.enqueue_saturday_dungeon_push_v1(timestamp with time zone)','11cca92ad230d5cc99f393c709946d53','and (e.availability->>''remaining'')::int>0','and (e.availability->>''remaining'')::int>0 and private.erasure_background_account_open_candidate(e.account_id)'),
 ('private.dispatch_saturday_dungeon_push_v1(timestamp with time zone)','0b249219dbfc135af116ceca73b7f805','  loop
    if coalesce(v_row.dungeon_reminders_enabled,false)=false','  loop
    if not private.erasure_background_account_open_candidate(v_row.account_id) then continue;end if;
    if coalesce(v_row.dungeon_reminders_enabled,false)=false')
 ) q(signature,hash,anchor,replacement)
 loop
 p:=to_regprocedure(r.signature);
 def:=pg_get_functiondef(p);
 if md5(def) is distinct from r.hash or not exists(select 1 from pg_proc x where x.oid=p and x.prosecdef)
 or has_function_privilege('authenticated',p,'execute') or has_function_privilege('anon',p,'execute') or not has_function_privilege('service_role',p,'execute')
 then raise exception 'ERASURE_BACKGROUND_RPC_DRIFT %',r.signature;end if;
 if (length(def)-length(replace(def,r.anchor,'')))/length(r.anchor)<>1 then raise exception 'ERASURE_BACKGROUND_ANCHOR %',r.signature;end if;
 execute replace(def,r.anchor,r.replacement);
 end loop;
end $patch$;
