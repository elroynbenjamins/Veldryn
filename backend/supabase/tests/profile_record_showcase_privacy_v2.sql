begin;
do $$
declare r jsonb := '{"highest_single_hit":{"value":900,"characterId":"hero-a","contextLabel":"secret","eventId":"private","achievedAtMs":10},"highest_single_heal":{"value":700,"characterId":"hero-b","achievedAtMs":20},"longest_activity_seconds":{"value":108000,"characterId":"hero-a"},"highest_critical_hit":{"value":500},"unknown":{"value":3,"characterId":"hero-a"}}'; x jsonb;
begin
 x:=private.profile_pinned_records_v2(r,array['highest_single_hit','highest_single_heal','longest_activity_seconds','highest_critical_hit','unknown'],'hero-a');
 if x <> '{"highest_single_hit":{"recordId":"highest_single_hit","value":900,"achievedAtMs":10}}'::jsonb then raise exception 'hero A pin isolation failed: %',x;end if;
 x:=private.profile_pinned_records_v2(r,array['highest_single_hit','highest_single_heal'],'hero-b');
 if x <> '{"highest_single_heal":{"recordId":"highest_single_heal","value":700,"achievedAtMs":20}}'::jsonb then raise exception 'hero B pin isolation failed: %',x;end if;
 if private.profile_pinned_records_v2(r,'{}','hero-a') <> '{}'::jsonb or private.profile_pinned_records_v2(r,array['highest_single_hit'],null) <> '{}'::jsonb then raise exception 'empty or missing hero failed';end if;
end $$;
rollback;
