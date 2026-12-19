import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';

// Generates aggregate-only SQL from the actual candidate, not an independent
// copy of its metric logic. It never connects to a database or writes files.
// Usage: node tools/remembrance-2026-preview.mjs | psql -X -qAt -v ON_ERROR_STOP=1
// Explicitly select a reviewed read-only database connection in the shell.
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const candidate=readFileSync(resolve(root,'docs/roadmap/remembrance/chronicle-2026-extended-finalizer-candidate.sql'),'utf8');
const start=candidate.indexOf(' with eligible as (');
const end=candidate.indexOf(' insert into private.remembrance_chronicle_snapshots',start);
if(start<0||end<=start)throw Error('Chronicle writer query markers changed; re-review preview generator');
const cutoff="timestamptz '2026-12-31 00:00+00'";
const projection=candidate.slice(start,end).trim().replace(/\bcutoff\b/g,cutoff);
if(/\b(insert|update|delete|truncate|alter|drop|grant|revoke|call|execute|lock)\b/i.test(projection))throw Error('Preview must be SELECT-only');
if(!projection.startsWith('with eligible as (')||!projection.endsWith(')'))throw Error('Unexpected candidate projection shape');
const sql=projection+`,
 projected as (
  select e.id,e.created_at,coalesce(g.metrics,'[]'::jsonb) metrics from eligible e left join grouped g on g.id=e.id
 ), flat as (
  select p.id,p.created_at,m->>'key' key,(m->>'value')::numeric val,m->>'coverage' coverage,(m->>'trackedSinceMs')::numeric tracked
  from projected p cross join lateral jsonb_array_elements(p.metrics) m
 ), metric_counts as (
  select key,count(*) records,count(distinct id) accounts,min(val) min_value,max(val) max_value,sum(val) total
  from flat group by key
 )
 select jsonb_build_object(
  'eligible_accounts',(select count(*) from projected),
  'nonempty_accounts',(select count(*) from projected where jsonb_array_length(metrics)>0),
  'empty_accounts',(select count(*) from projected where jsonb_array_length(metrics)=0),
  'max_metrics',(select coalesce(max(jsonb_array_length(metrics)),0) from projected),
  'total_metrics',(select count(*) from flat),
  'invalid_metrics',(select count(*) from flat where key is null or val is null or val<0 or val>9007199254740991 or val<>trunc(val) or tracked is null
   or tracked<floor(extract(epoch from greatest(created_at,timestamptz '2026-01-01 00:00+00'))*1000)
   or tracked>=extract(epoch from ${cutoff})*1000 or coverage is null or coverage not in ('partial','snapshot','complete')),
  'duplicate_metric_keys',(select count(*) from (select id,key from flat group by id,key having count(*)>1) d),
  'meaningful_observed_zeroes',(select count(*) from flat where coverage='snapshot' and val=0),
  'metric_breakdown',(select coalesce(jsonb_agg(to_jsonb(mc) order by key),'[]'::jsonb) from metric_counts mc)
 ) as preview;`;
process.stdout.write("begin read only;\nset local lock_timeout='2s';\nset local statement_timeout='15s';\n"+sql+"\nrollback;\n");
