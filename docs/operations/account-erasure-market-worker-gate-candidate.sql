-- REVIEW ONLY. Requires installed market inventory and existing worker.
-- Worker invokes a maintenance-only check with NOWAIT table locks.
-- No automated cleanup, trade cancellation, or authorization of Auth deletion.
do $patch$
declare p regprocedure; def text; anchor text;
begin
 p:=to_regprocedure('private.erasure_record_candidate(uuid,uuid,bigint,uuid,text,uuid,jsonb)');
 if p is null then raise exception 'ERASURE_WORKER_MISSING';end if;
 def:=pg_get_functiondef(p);
 anchor:='if advance and j.step_index<=5 and not exists(select 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced) then raise exception ''FENCE_MISSING'';end if;';
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_WORKER_DRIFT';end if;
 execute replace(def,anchor,anchor||chr(10)||' if advance and j.step_index=5 then perform private.erasure_require_market_clear_candidate(a);end if;');
end $patch$;
