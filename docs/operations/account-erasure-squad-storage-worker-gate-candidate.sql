-- REVIEW ONLY. Compose after residual and market worker checks.
-- Metadata checks cannot prove external object removal or all writers fenced.
do $patch$
declare p regprocedure; def text; anchor text;
begin
 p:=to_regprocedure('private.erasure_record_candidate(uuid,uuid,bigint,uuid,text,uuid,jsonb)');
 if p is null then raise exception 'ERASURE_WORKER_MISSING';end if;
 def:=pg_get_functiondef(p);
 anchor:='if advance and j.step_index=5 then perform private.erasure_require_market_clear_candidate(a);end if;';
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_WORKER_DRIFT';end if;
 execute replace(def,anchor,anchor||chr(10)||' if advance and j.step_index in (5,7) then perform private.erasure_require_squad_storage_clear_candidate(a);end if;');
end $patch$;
