-- REVIEW / OPERATOR ONLY. Run only after approved source adapters, source
-- replay guarantees, historical import, year/cutoff integration and load tests.
-- The routine itself enforces retention and transaction-level locks.
-- No activation on migration installation; a separate opt-in is required.
-- UTC 03:20 daily, off the hour to reduce competition with other jobs.
begin;
do $$begin
 if to_regprocedure('private.chronicle_online_compact_checked_v1(date)') is null then raise exception 'chronicle_rollup_missing';end if;
 if not exists(select 1 from pg_extension where extname='pg_cron') then raise exception 'pg_cron_missing';end if;
 if exists(select 1 from cron.job where jobname='chronicle-stats-rollup-v1') then raise exception 'chronicle_rollup_job_already_exists';end if;
end$$;
select cron.schedule('chronicle-stats-rollup-v1','20 3 * * *',
 $job$set lock_timeout='2s'; set statement_timeout='30s'; select * from private.chronicle_online_compact_checked_v1();$job$);
-- Register inactive. Do not enable until source import and validation complete.
select cron.alter_job(job_id:=jobid,active:=false) from cron.job where jobname='chronicle-stats-rollup-v1';
commit;
-- Separate authorized activation after review:
-- select cron.alter_job(job_id:=jobid,active:=true) from cron.job where jobname='chronicle-stats-rollup-v1';
