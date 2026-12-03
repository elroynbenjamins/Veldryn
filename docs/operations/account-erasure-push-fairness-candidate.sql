-- REVIEW ONLY. Compose after the exact background notification fence patch.
-- Prefilter persistently ineligible rows BEFORE the bounded selection.
-- Snapshot eligibility is not authoritative: retain the existing locked
-- check inside the loop to catch concurrent fencing and lock contention.
-- No canceled or delivered status invented, no retention policy change.
do $patch$
declare p regprocedure; def text; anchor text; revised text;
begin
 p:=to_regprocedure('private.dispatch_saturday_dungeon_push_v1(timestamptz)');
 def:=pg_get_functiondef(p);
 anchor:='order by o.id limit 100 for update of o skip locked';
 if position('private.erasure_background_account_open_candidate(v_row.account_id)' in def)=0
 or (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_PUSH_FAIRNESS_DRIFT';end if;
 revised:=replace(def,anchor,
 'and exists(select 1 from private.account_erasure_write_fence_candidate f where f.account_id=o.account_id and not f.fenced)'||chr(10)||
 '    and exists(select 1 from auth.users u where u.id=o.account_id)'||chr(10)||
 '    order by o.next_attempt_at,o.id limit 100 for update of o skip locked');
 execute revised;
end $patch$;
