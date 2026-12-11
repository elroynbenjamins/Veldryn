-- Staging/disposable DB only, inside candidate transaction.
do $$declare a uuid:='00000000-0000-4000-8000-000000025571'; b uuid:='00000000-0000-4000-8000-000000025572'; d date:=(clock_timestamp() at time zone 'UTC')::date; oldest date:=date_trunc('month',(d-150)::timestamp)::date; t timestamptz; before_total numeric; after_total numeric; n bigint; before_metrics jsonb; after_metrics jsonb; range_end date:=(date_trunc('month',d::timestamp)+interval '1 month')::date;begin
 insert into auth.users(id,created_at,raw_app_meta_data) values(a,clock_timestamp(),'{}'),(b,clock_timestamp(),'{}');
 t:=oldest::timestamp at time zone 'UTC';
 if private.chronicle_stats_accept_v1(a,'online_game_v1','old',t,'{"monstersDefeated":7,"durationMs.combat":60000}')<>'accepted' then raise exception 'accept';end if;
 if private.chronicle_stats_accept_v1(a,'online_game_v1','old',t,'{"monstersDefeated":7,"durationMs.combat":60000}')<>'duplicate' then raise exception 'duplicate';end if;
 begin
  perform private.chronicle_stats_accept_v1(a,'online_game_v1','old',t,'{"monstersDefeated":8}');
  raise exception 'conflicting replay accepted';
 exception when raise_exception then if sqlerrm<>'chronicle_receipt_conflict' then raise;end if;end;
 perform private.chronicle_stats_accept_v1(a,'online_game_v1','middle',(d-30)::timestamp at time zone 'UTC','{"monstersDefeated":11,"durationMs.mining":20000}');
 perform private.chronicle_stats_accept_v1(a,'online_game_v1','recent',(d-1)::timestamp at time zone 'UTC','{"monstersDefeated":5,"craftingActions":3}');
 perform private.chronicle_stats_accept_v1(b,'online_game_v1','old',t,'{"monstersDefeated":100}');
 select sum((metrics->>'monstersDefeated')::numeric) into before_total from private.chronicle_stats_months_v1(a,date '2026-01-01',(date_trunc('month',d::timestamp)+interval '1 month')::date);
 select metrics into before_metrics from private.chronicle_stats_period_v1(a,date '2026-01-01',range_end);
 if before_total is distinct from 23 then raise exception 'initial total: %',before_total;end if;
 for i in 1..16 loop perform private.chronicle_stats_compact_v1(d);end loop;
 select sum((metrics->>'monstersDefeated')::numeric),sum(receipt_count) into after_total,n from private.chronicle_stats_months_v1(a,date '2026-01-01',(date_trunc('month',d::timestamp)+interval '1 month')::date);
 select metrics into after_metrics from private.chronicle_stats_period_v1(a,date '2026-01-01',range_end);
 if after_metrics is distinct from before_metrics then raise exception 'metric conservation failed';end if;
 if (select count(*) from private.chronicle_stats_days_v1(a,d-31,d))<>2 then raise exception 'daily union incomplete';end if;
 begin
  perform private.chronicle_stats_days_v1(a,oldest,d);
  raise exception 'archived daily read accepted';
 exception when raise_exception then if sqlerrm<>'chronicle_daily_range_unavailable' then raise;end if;end;
 if after_total is distinct from before_total or n<>3 then raise exception 'rollup changed totals';end if;
 if (select count(*) from private.chronicle_stats_raw_v1 where account_id=a)<>1 or (select count(*) from private.chronicle_stats_daily_v1 where account_id=a)<>1 or (select count(*) from private.chronicle_stats_monthly_v1 where account_id=a)<>1 then raise exception 'wrong retention layer';end if;
 if private.chronicle_stats_accept_v1(a,'online_game_v1','old',t,'{"monstersDefeated":7,"durationMs.combat":60000}')<>'sealed' then raise exception 'old replay not sealed';end if;
 if private.chronicle_stats_accept_v1(a,'online_game_v1','late',(d-1)::timestamp at time zone 'UTC','{"monstersDefeated":2}')<>'accepted' then raise exception 'late settlement rejected';end if;
 if (select sum((metrics->>'monstersDefeated')::numeric) from private.chronicle_stats_months_v1(a,date '2026-01-01',(date_trunc('month',d::timestamp)+interval '1 month')::date))<>25 then raise exception 'late settlement not included';end if;
 if has_table_privilege('authenticated','private.chronicle_stats_raw_v1','SELECT') or has_function_privilege('service_role','private.chronicle_stats_accept_v1(uuid,text,text,timestamp with time zone,jsonb)','EXECUTE') then raise exception 'permission leak';end if;
end$$;
rollback;