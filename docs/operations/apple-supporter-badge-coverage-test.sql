do $$
declare t timestamptz:='2026-12-02 12:00:00+00'; x record;
begin
 select * into x from private.apple_supporter_coverage_math_candidate(t,false,null,false,null,t+interval '1 day');
 if x.active is distinct from true or x.coverage_until is distinct from t+interval '1 day' then raise exception 'Apple only';end if;
 select * into x from private.apple_supporter_coverage_math_candidate(t,true,t+interval '2 days',false,t+interval '3 days',t+interval '1 day');
 if x.active is distinct from true or x.coverage_until is distinct from t+interval '3 days' then raise exception 'overlap max';end if;
 select * into x from private.apple_supporter_coverage_math_candidate(t,true,null,false,null,t+interval '1 day');
 if x.active is distinct from true or x.coverage_until is not null then raise exception 'Google lifetime';end if;
 select * into x from private.apple_supporter_coverage_math_candidate(t,false,null,true,null,t+interval '1 day');
 if x.active is distinct from true or x.coverage_until is not null then raise exception 'promo lifetime';end if;
 select * into x from private.apple_supporter_coverage_math_candidate(t,false,t+interval '3 days',false,t,t);
 if x.active is distinct from false or x.coverage_until is not null then raise exception 'expired or inactive';end if;
 select * into x from private.apple_supporter_coverage_math_candidate(t,null,null,null,null,null);
 if x.active is distinct from false or x.coverage_until is not null then raise exception 'no sources';end if;
 select * into x from private.apple_supporter_coverage_candidate('00000000-0000-4000-8000-000000000001');
 if x.active is distinct from false or x.coverage_until is not null then raise exception 'unknown account';end if;
 if has_function_privilege('authenticated','private.apple_supporter_coverage_candidate(uuid)','EXECUTE') or has_function_privilege('service_role','private.apple_supporter_coverage_candidate(uuid)','EXECUTE') then raise exception 'helper exposed';end if;
end $$;