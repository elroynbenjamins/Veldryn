/**
 * Installs exactly the 2.0.7 database files of tools/release-207-database.manifest.mjs, one by one, and opens nothing.
 * Never 'supabase db push': the history of the projects differs from the folder. Started by hand from
 * .github/workflows/release-207-database.yml; the plan is docs/operations/2.0.7-rollout.md.
 *
 *   node tools/release-207-database.mjs <mode> --environment staging|production
 *
 *   inspect    reads only: what is installed, what would run, what is missing, whether the modes are closed (default)
 *   evidence   reads GitHub only: may this commit go to production?
 *   apply      runs the missing files, then sets WORLD_BOSS_CHEST_SECRET when it does not exist
 *   rehearse   staging only: tools/release-207-rehearsal.mjs
 *   compare    staging only, reads: is the Market there the one these files make? tools/release-207-market-adoption.mjs
 *   clear-testers  staging only: takes every tester off the list with a refund, and closes the modes
 *   prepare    staging only: closes the Market that was opened there by hand, so that the files from V24 on can follow
 *   cleanup    staging only: removes what an interrupted rehearsal left behind
 *   hash       prints the manifest hash; needs nothing
 *
 * Each file runs in ONE transaction that also checks that nobody else is installing, that the modes are still closed and
 * that there are no testers, and writes the file in supabase_migrations.schema_migrations. So a file is either there and
 * recorded, or not there at all. The first error stops the run; running it again goes on with the files that are missing.
 *
 * Environment: SUPABASE_ACCESS_TOKEN, PROJECT_REF, and for production RELEASE_CONFIRMATION, STAGING_APPLY_RUN_ID,
 * STAGING_REHEARSAL_RUN_ID, GH_TOKEN, GITHUB_REPOSITORY, GITHUB_SHA. Nothing it prints comes from a player.
 */
import {createHash,randomBytes} from 'node:crypto';
import {appendFileSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {ENVIRONMENTS,FILES,MODES,maybe} from './release-207-database.manifest.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const CONFIRMATION='INSTALL 2.0.7 DATABASE ON PRODUCTION';
export const SECRET='WORLD_BOSS_CHEST_SECRET';
export const WORKFLOW='.github/workflows/release-207-database.yml';
const HISTORY='supabase_migrations.schema_migrations';
const LOCK="hashtextextended('release-207-database',0)";
const pause=milliseconds=>new Promise(resolve=>setTimeout(resolve,milliseconds));
const sha256=text=>createHash('sha256').update(text).digest('hex');
const quote=text=>`'${String(text).replaceAll("'","''")}'`;
export class Refusal extends Error{}
const refuse=message=>{throw new Refusal(message);};

/* ------------------------------------------------------------------ the files */

/** The top-level statements of an SQL file with their places in the text: comments, strings and $bodies$ are skipped. */
export function statements(sql){
 const found=[];let start=-1,i=0;
 const skipTo=(end,from)=>{const at=sql.indexOf(end,from);if(at<0)refuse(`SQL_NOT_UNDERSTOOD: no closing ${end}`);return at+end.length;};
 while(i<sql.length){
  if(/\s/.test(sql[i])){i++;continue;}
  if(sql.startsWith('--',i)){const end=sql.indexOf('\n',i);i=end<0?sql.length:end+1;continue;}
  if(sql.startsWith('/*',i)){i=skipTo('*/',i+2);continue;}
  if(sql[i]===';'){if(start>=0)found.push({start,end:i+1,text:sql.slice(start,i)});start=-1;i++;continue;}
  if(start<0)start=i;
  if(sql[i]==="'"){
   const escapes=/[eE]/.test(sql[i-1]??'')&&!/\w/.test(sql[i-2]??'');
   for(i++;;i++){
    if(i>=sql.length)refuse('SQL_NOT_UNDERSTOOD: string without an end');
    if(escapes&&sql[i]==='\\'){i++;continue;}
    if(sql[i]==="'"){if(sql[i+1]==="'"){i++;continue;}i++;break;}
   }
   continue;
  }
  if(sql[i]==='"'){i=skipTo('"',i+1);continue;}
  const tag=sql[i]==='$'&&!/\w/.test(sql[i-1]??'')&&/^\$(?:[A-Za-z_]\w*)?\$/.exec(sql.slice(i,i+80))?.[0];
  if(tag){i=skipTo(tag,i+tag.length);continue;}
  i++;
 }
 if(start>=0)found.push({start,end:sql.length,text:sql.slice(start)});
 return found;
}

const asksList=(signature,text)=>`coalesce((select position('${text}(' in prosrc)>0 from pg_proc where oid=to_regprocedure('${signature}')),false)`;
/** What is open, as one json value. Works before and after the installation. */
function closedReport(){
 const keys=Object.values(MODES).map(quote).join(',');
 const on=(name,condition='enabled')=>`coalesce(${maybe(name,`select bool_or(${condition}) from ${name}`)},'false')='true'`;
 return `jsonb_build_object(
  'openModes',(select coalesce(jsonb_agg(config_key order by config_key),'[]') from public.ops_remote_config where config_key in (${keys}) and enabled),
  'partySwitches',${on('private.party_weekly_event_gate_v2')} or ${on('private.party_event_leaderboard_gate_v2')} or ${on('public.party_sigil_shop_settings_v1')} or ${on('private.party_event_testing_v1')},
  'testers',(select count(distinct id) from (select (regexp_matches(current_value::text,'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}','gi'))[1] id
     from public.ops_remote_config where config_key in (${keys})) x)
   +coalesce(${maybe('private.live_mode_testers_v1','select count(*) from private.live_mode_testers_v1')},'0')::bigint,
  'goodsHolders',(select count(distinct lower(m[1])) from public.ops_remote_config,regexp_matches(current_value::text,'([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})','gi') m where config_key='feature.player_market.goods')
   +(select case when current_value::text ~ 'mode[^,]*all' then 1 else 0 end from (select max(current_value::text) current_value from public.ops_remote_config where config_key='feature.player_market.goods') g),
  'marketWithoutList',${on('private.market_runtime_guard_v1','trading_enabled')} and not (${asksList('public.market_status_v18()','private.market_access_v24')} and ${asksList('private.market_require_access_v24(boolean,boolean)','private.market_access_v24')} and ${asksList('private.market_access_v24(uuid)','private.live_mode_allows_v1')}))`;
}
export const isClosed=report=>report.openModes.length===0&&report.partySwitches===false&&Number(report.testers)===0&&report.marketWithoutList===false;
/** Accounts with goods left in the Market, written by its worker: they see the entry, but may use nothing. No testers. */
const holders=report=>Number(report.goodsHolders)?`; ${report.goodsHolders} account(s) still have goods in the Market from earlier (no access)`:'';
const describeClosed=report=>isClosed(report)?`all three modes closed, no testers${holders(report)}`:
 `NOT CLOSED: open ${report.openModes.join(', ')||'none'}; Party Event switches ${report.partySwitches?'ON':'off'}; testers ${report.testers}${report.marketWithoutList?'; the Market trades WITHOUT asking the tester list':''}${holders(report)}`;
/** Asked inside the transaction of every file, as somebody who is no tester: the functions themselves must say closed. */
const STRANGER=`
do $release_207_stranger$ declare v jsonb;v_open boolean;v_id text:=gen_random_uuid()::text;begin
 if to_regprocedure('private.live_mode_allows_v1(text,uuid)') is not null then
  execute 'select bool_or(private.live_mode_allows_v1(m,$1::uuid)) from unnest(array[${Object.keys(MODES).map(mode=>`''${mode}''`).join(',')}]) m' into v_open using v_id;
  if v_open is distinct from false then raise exception 'RELEASE_207_MODES_NOT_CLOSED: a stranger is let in';end if;
 end if;
 if to_regprocedure('public.market_status_v18()') is not null then
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_id,'role','authenticated')::text,true),set_config('request.jwt.claim.sub',v_id,true);
  execute 'select public.market_status_v18()' into v;
  perform set_config('request.jwt.claims','',true),set_config('request.jwt.claim.sub','',true);
  if v->'enabled' is distinct from 'false'::jsonb or coalesce(v->'equipmentEnabled','false')<>'false' or coalesce(v->'ordersEnabled','false')<>'false' then raise exception 'RELEASE_207_MODES_NOT_CLOSED: the Market is open for a stranger';end if;
 end if;
end $release_207_stranger$;`;

const OPENED_SQL=closedReport();
/** One file as one request: its own begin/commit is used when it has them, otherwise one is put around it. */
export function transaction(file,sql,recorded){
 const all=statements(sql),is=(s,pattern)=>pattern.test(s.text);
 const begins=all.filter(s=>is(s,/^(begin|start\s+transaction)\b/i)),ends=all.filter(s=>is(s,/^(commit|end|rollback|abort)\b/i));
 if(!all.length)refuse(`${file.version}: the file is empty`);
 const alone=all.find(s=>is(s,/^(vacuum|reindex|cluster|alter\s+system|create\s+database|drop\s+database|savepoint|prepare\s+transaction)\b/i)||/\bconcurrently\b/i.test(s.text)||/^alter\s+type\b[\s\S]*\badd\s+value\b/i.test(s.text)||/^\\/.test(s.text));
 if(alone)refuse(`${file.version}: a statement cannot run in one transaction with the rest: ${alone.text.slice(0,60)}`);
 const own=begins.length===1&&ends.length===1&&begins[0]===all[0]&&ends[0]===all.at(-1)&&/^commit$/i.test(ends[0].text.trim());
 if(!own&&(begins.length||ends.length))refuse(`${file.version}: its transactions are not one begin first and one commit last`);
 const before=`set local lock_timeout='5s';set local statement_timeout='90s';set local idle_in_transaction_session_timeout='90s';
do $release_207_before$ begin
 if not pg_try_advisory_xact_lock(${LOCK}) then raise exception 'RELEASE_207_ANOTHER_RUN_IS_BUSY';end if;
 if exists(select 1 from ${HISTORY} where version=${quote(file.version)}) then raise exception 'RELEASE_207_ALREADY_RECORDED';end if;
${recorded===undefined&&file.before?.length?` if exists(select 1 from ${HISTORY} where version in (${file.before.map(quote).join(',')})) or ${file.before.map(v=>`(${FILES.find(f=>f.version===v).present})`).join(' or ')} then raise exception 'RELEASE_207_WOULD_UNDO_A_LATER_FILE';end if;
`:''}end $release_207_before$;
`;
 const after=`
do $release_207_after$ declare v jsonb;begin
 v:=${OPENED_SQL};
 if v->'openModes'<>'[]' or v->'partySwitches'<>'false' or v->'testers'<>'0' or v->'marketWithoutList'<>'false' then raise exception 'RELEASE_207_MODES_NOT_CLOSED';end if;
end $release_207_after$;${STRANGER}
${recordSql(file,recorded??sql,recorded!==undefined)}
`;
 return own?sql.slice(0,begins[0].end)+'\n'+before+sql.slice(begins[0].end,ends[0].start)+after+'commit;\n':'begin;\n'+before+sql+'\n;'+after+'commit;\n';
}
const recordSql=(file,sql,only)=>`insert into ${HISTORY}(version,name,statements) values(${quote(file.version)},${quote(file.name)},array[${quote(`-- ${file.path} sha256 ${sha256(sql)}, ${only?'was there already, only recorded':'installed'} by tools/release-207-database.mjs`)}]);`;

export function loadFiles(entries=FILES){
 const versions=entries.map(f=>f.version);
 if(new Set(versions).size!==versions.length||versions.some(v=>!/^\d{14}$/.test(v)))refuse('MANIFEST: every file needs its own version');
 if(entries.some(f=>!/^[a-z0-9_]+$/.test(f.name)))refuse('MANIFEST: unexpected name');
 return entries.map(file=>{const sql=readFileSync(path.join(root,file.path),'utf8').replace(/\r\n/g,'\n');return {...file,sql,sha256:sha256(sql)};});
}
/** Order, versions and exact contents. The probes and the per-project notes are left out on purpose: see the manifest. */
export const manifestHash=files=>sha256(JSON.stringify(files.map(f=>[f.version,f.name,f.path,f.sha256])));

/* ------------------------------------------------------------------ the projects */

/** Errors of the database, short and without anything that could be somebody's data. */
export function safeError(text){
 return String(text).split(/\n|\\n/)[0].replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi,'<id>').replace(/\S+@\S+/g,'<mail>').replace(/\([^()]*\)=\([^()]*\)/g,'(...)').slice(0,300);
}
function base(url){
 // Only for the test of this file: a stand-in on the same machine. A loopback address can never be a project.
 const test=process.env.RELEASE_207_TEST_API;
 if(!test)return url;
 if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(test))refuse('RELEASE_207_TEST_API must be a loopback address');
 return test;
}
export function project(environment,env=process.env){
 const target=Object.hasOwn(ENVIRONMENTS,environment??'')?ENVIRONMENTS[environment]:refuse('Choose --environment staging or production');
 if(env.PROJECT_REF!==target.ref)refuse(`PROJECT_REF does not belong to ${environment}`);
 if(!env.SUPABASE_ACCESS_TOKEN)refuse(`SUPABASE_ACCESS_TOKEN is missing in the GitHub environment supabase-${environment}`);
 const management=base('https://api.supabase.com')+'/v1/projects/'+target.ref;
 const headers={Authorization:'Bearer '+env.SUPABASE_ACCESS_TOKEN,'Content-Type':'application/json'};
 const call=async(route,{method='GET',body,timeout=30_000}={})=>{
  let response,raw;
  try{response=await fetch(management+route,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(timeout)});raw=await response.text();}
  catch(error){throw Error(`no answer from the Management API (${error.name})`);}
  let data;try{data=JSON.parse(raw);}catch{data=null;}
  if(!response.ok)throw Object.assign(Error(`HTTP ${response.status}: ${safeError(data?.message??data?.error??'no message')}`),{answered:response.status<500&&response.status!==408});
  return data;
 };
 return {
  environment,...target,
  origin:base(`https://${target.ref}.supabase.co`),
  /** One SELECT, with the read-only role of the platform. Returns the json value named r. */
  async read(select){const rows=await call('/database/query',{method:'POST',body:{query:`select (${select}) as r`,read_only:true},timeout:60_000});return rows[0].r;},
  write:sql=>call('/database/query',{method:'POST',body:{query:sql},timeout:180_000}),
  secretNames:async()=>(await call('/secrets')).map(row=>row.name),
  setSecret:(name,value)=>call('/secrets',{method:'POST',body:[{name,value}]}),
  async keys(){
   const rows=await call('/api-keys?reveal=true'),key=name=>rows.find(row=>row.name===name)?.api_key??refuse(`The ${name} key of the project is not available`);
   return {anon:key('anon'),service:key('service_role')};
  },
 };
}

/* ------------------------------------------------------------------ inspect */

/** The text of a file without spaces and semicolons: other tools split a file in statements before they record it. */
const plain=sql=>createHash('md5').update(sql.replace(/[ \t\r\n;]/g,'')).digest('hex');

export async function inspect(target,files){
 if(!await target.read(`to_jsonb(to_regclass('${HISTORY}') is not null and to_regclass('public.ops_remote_config') is not null)`))refuse('This is not a Veldryn database: no migration history or no settings');
 const found=await target.read(`jsonb_build_object('closed',${OPENED_SQL},
  'history',(select coalesce(jsonb_agg(jsonb_build_object('version',version,'name',name,'note',case when statements[1] like '%release-207-database%' then statements[1] end,'plain',md5(regexp_replace(array_to_string(statements,''),'[ \\t\\r\\n;]','','g')))),'[]') from ${HISTORY}
   where version in (${[...files.map(f=>f.version),...Object.values(target.installedAs)].map(quote).join(',')}) or name in (${files.map(f=>quote(f.name)).join(',')})),
  'files',jsonb_build_object(${files.map(f=>`${quote(f.version)},jsonb_build_object('present',(${f.present}),'missing',array_to_json(array_remove(array[null${(f.needs??[]).map(([name,sql])=>`,case when (${sql}) is true then null else ${quote(name)} end`).join('')}]::text[],null)))`).join(',\n')}))`);
 const recorded=new Map(found.history.map(row=>[row.version,row])),status={};
 for(const file of files){
  const {present,missing}=found.files[file.version],row=recorded.get(file.version),alias=target.installedAs[file.version];
  const elsewhere=found.history.find(r=>r.name===file.name&&r.version!==file.version);
  const installed=row||(alias&&recorded.has(alias));
  status[file.version]=
   row?.note&&!row.note.includes(file.sha256)?{state:'blocked',why:'recorded, but the file has other contents now than when it was installed'}:
   installed&&present===false?{state:'blocked',why:'recorded, but its objects are not there'}:
   row&&!row.note&&alias!==file.version&&row.plain!==plain(file.sql)?{state:'blocked',why:'recorded by another tool with another text: compare, then write its own number in installedAs'}:
   installed?{state:'recorded',why:row?.note?'':row?'by another tool':'as '+alias}:
   present&&target.recordWithoutRunning.includes(file.version)?{state:'record',why:'its objects are there; only the history is written'}:
   elsewhere?{state:'blocked',why:`the same name is recorded as ${elsewhere.version}: compare, then fill in installedAs`}:
   missing.length?{state:'blocked',why:'missing: '+missing.join('; ')}:
   present&&!file.repeatable?{state:'blocked',why:'its objects are there, but nothing is recorded: compare, then fill in recordWithoutRunning'}:
   {state:'run',why:present?'already there, can run twice':''};
 }
 for(const file of files)if(status[file.version].state==='run'){
  // A file that comes later in the list and is there already may be overwritten by this one.
  const later=(file.before??[]).filter(v=>found.files[v].present);
  if(later.length)status[file.version]={state:'blocked',why:`${later.join(', ')} is there already and this file would undo it`};
 }
 return {status,closed:found.closed,secret:(await target.secretNames()).includes(SECRET)};
}
export const waiting=(files,report)=>files.filter(f=>['run','record'].includes(report.status[f.version].state));
export const blocked=(files,report)=>files.filter(f=>report.status[f.version].state==='blocked');

export function print(lines){
 const text=lines.join('\n');console.log(text);
 if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,text+'\n\n');
}
function printReport(target,files,report){
 print([`### 2.0.7 database on ${target.environment}`,'',`* Manifest: \`${manifestHash(files)}\``,`* Modes: ${describeClosed(report.closed)}`,`* Secret ${SECRET}: ${report.secret?'exists':'missing'}`,'',
  '| Version | File | State | Note |','| --- | --- | --- | --- |',...files.map(f=>`| ${f.version} | ${f.name} | ${report.status[f.version].state} | ${report.status[f.version].why.replaceAll('|','/')} |`)]);
}

/* ------------------------------------------------------------------ evidence for production */

/** Throws unless this exact commit passed its merge gate and staging has the same files, installed and rehearsed. */
export async function checkEvidence(files,env=process.env){
 if(env.RELEASE_CONFIRMATION!==CONFIRMATION)refuse(`Production needs the confirmation: ${CONFIRMATION}`);
 const repository=env.GITHUB_REPOSITORY??'',sha=env.GITHUB_SHA??'';
 if(!/^[\w.-]+\/[\w.-]+$/.test(repository)||!/^[0-9a-f]{40}$/.test(sha)||!env.GH_TOKEN)refuse('Production can only be installed from the GitHub workflow');
 const github=async route=>{
  const response=await fetch(`${base('https://api.github.com')}/repos/${repository}${route}`,{headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+env.GH_TOKEN},signal:AbortSignal.timeout(30_000)});
  if(!response.ok)refuse(`GitHub answered HTTP ${response.status} for ${route.split('?')[0]}`);
  return response.json();
 };
 // As supabase-deploy.yml: the newest merge-gate of this commit counts, and only GitHub Actions can report it.
 const gate=(await github(`/commits/${sha}/check-runs?check_name=merge-gate&per_page=100`)).check_runs.filter(run=>run.app?.slug==='github-actions').sort((a,b)=>a.id-b.id).at(-1);
 if(gate?.conclusion!=='success')refuse(`merge-gate of ${sha} is '${gate?gate.conclusion??gate.status:'missing'}'`);
 const hash=manifestHash(files);
 for(const [what,id] of [['apply',env.STAGING_APPLY_RUN_ID],['rehearse',env.STAGING_REHEARSAL_RUN_ID]]){
  if(!/^\d{1,20}$/.test(id??''))refuse(`Give the run id of the successful staging '${what}'`);
  const run=await github(`/actions/runs/${id}`);
  if(run.path?.split('@')[0]!==WORKFLOW||run.event!=='workflow_dispatch'||run.head_branch!=='main'||run.conclusion!=='success')refuse(`Run ${id} is not a successful run of ${WORKFLOW} on main`);
  // Written by the workflow only after the step succeeded. The name carries the mode, the project and the hash.
  const {artifacts}=await github(`/actions/runs/${id}/artifacts?per_page=100`);
  if(!artifacts.some(a=>a.name===artifactName(what,hash)&&!a.expired))refuse(`Run ${id} is not a staging '${what}' of these files (manifest ${hash.slice(0,12)})`);
 }
 print([`merge-gate of \`${sha}\` succeeded; staging has manifest \`${hash}\` installed (run ${env.STAGING_APPLY_RUN_ID}) and rehearsed (run ${env.STAGING_REHEARSAL_RUN_ID}).`]);
}
export const artifactName=(mode,hash)=>`release-207-staging-${mode}-${hash}`;

/* ------------------------------------------------------------------ apply */

export async function apply(target,files,env=process.env){
 if(target.environment==='production')await checkEvidence(files,env);
 // Understand every file before the first one runs.
 const requests=new Map(files.map(f=>[f.version,transaction(f,f.sql)]));
 const report=await inspect(target,files);
 printReport(target,files,report);
 if(!isClosed(report.closed))refuse(`Nothing was started. ${describeClosed(report.closed)}`);
 if(target.environment==='production'&&Number(report.closed.goodsHolders))refuse(`Nothing was started. Nobody can have goods in the Market yet${holders(report.closed)}`);
 if(blocked(files,report).length)refuse(`Nothing was started. ${blocked(files,report).length} file(s) are blocked, see the list`);
 for(const file of waiting(files,report)){
  const started=Date.now(),recordOnly=report.status[file.version].state==='record';
  let failure;
  try{await target.write(recordOnly?transaction(file,'select 1;',file.sql):requests.get(file.version));}
  catch(error){failure=error;}
  // The history decides, not the answer: a lost answer can hide a commit, or a file that is still running.
  let done,busy=false;
  try{
   if(failure&&!failure.answered)for(const until=Date.now()+150_000;;await pause(2000)){
    busy=await target.read(`to_jsonb(exists(select 1 from pg_locks where locktype='advisory' and objsubid=1 and (classid::bigint<<32|objid::bigint)=${LOCK}))`);
    if(!busy||Date.now()>until)break;
   }
   done=await target.read(`to_jsonb(exists(select 1 from ${HISTORY} where version=${quote(file.version)}))`);
  }
  catch{throw Error(`${file.version} ${file.name}: UNKNOWN whether it ran (${failure?.message??'no answer'}). Run inspect before anything else`);}
  if(!done&&failure&&!failure.answered)throw Error(`${file.version} ${file.name}: ${failure.message}. ${busy?'It is STILL RUNNING':'It is not in the history'}. Later files were not started. Wait five minutes, then run inspect`);
  if(!done)throw Error(`${file.version} ${file.name} failed and changed nothing: ${failure?.message??'the history has no row'}. Later files were not started`);
  console.log(`${recordOnly?'recorded ':'installed'} ${file.version} ${file.name} (${((Date.now()-started)/1000).toFixed(1)} s)${failure?' - the answer was lost, the history confirms it':''}`);
 }
 await ensureSecret(target);
 const after=await inspect(target,files);
 printReport(target,files,after);
 if(waiting(files,after).length||blocked(files,after).length)throw Error('Not every file is installed and recorded');
 if(!isClosed(after.closed))throw Error(`After the installation: ${describeClosed(after.closed)}`);
 if(!after.secret)throw Error(`${SECRET} is still missing`);
 print([`PASS: every file is installed on ${target.environment}, all three modes are closed, no testers, ${SECRET} exists.`]);
}
/** Creates the secret when no secret has this name. Changing it during an event would change chest rolls, so never overwrite. */
export async function ensureSecret(target){
 if((await target.secretNames()).includes(SECRET)){console.log(`${SECRET} exists and stays as it is`);return false;}
 const value=randomBytes(32).toString('hex');
 // The runner takes this line out of the log and hides the value everywhere else.
 if(process.env.GITHUB_ACTIONS==='true')process.stdout.write(`::add-mask::${value}\n`);
 try{await target.setSecret(SECRET,value);}catch(error){throw Error(`${SECRET} could not be set: ${error.message.replaceAll(value,'<secret>')}`);}
 console.log(`${SECRET} was created`);return true;
}

/* ------------------------------------------------------------------ command line */

export async function main(argv=process.argv.slice(2),env=process.env){
 const mode=argv[0]&&!argv[0].startsWith('--')?argv[0]:'inspect',at=argv.indexOf('--environment'),environment=at<0?undefined:argv[at+1];
 if(!['inspect','evidence','apply','rehearse','cleanup','clear-testers','compare','prepare','hash'].includes(mode))refuse(`Unknown mode ${mode}`);
 const files=loadFiles();
 if(mode==='hash'){console.log(manifestHash(files));return;}
 if(mode==='evidence'){if(environment!=='production')refuse('Only production needs evidence');await checkEvidence(files,env);return;}
 if(['rehearse','cleanup','clear-testers','compare','prepare'].includes(mode)&&environment!=='staging')refuse(`${mode} exists for staging only`);
 const target=project(environment,env);
 if(mode==='inspect'){
  const report=await inspect(target,files);printReport(target,files,report);
  print([`To install: ${waiting(files,report).length}. Blocked: ${blocked(files,report).length}. Nothing was changed.`]);
 }else if(mode==='apply')await apply(target,files,env);
 else if(mode==='compare'||mode==='prepare'){
  const market=await import('./release-207-market-adoption.mjs');
  if(mode==='prepare')return market.prepare(target);
  const {stage,lines,leftovers}=await market.compare(target);
  print([`### The Market on ${environment}, compared at '${stage}'`,'',...lines,...(leftovers.length?[`Left over from an old experiment, unused: ${leftovers.length}`,...leftovers.map(line=>'  '+line)]:[]),`${lines.length} difference(s). Nothing was changed.`]);
 }
 else{const rehearsal=await import('./release-207-rehearsal.mjs');await (mode==='rehearse'?rehearsal.rehearse(target,files):mode==='clear-testers'?rehearsal.clearTesters(target):rehearsal.cleanup(target));}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))
 // Not awaited: the rehearsal imports this module, and that import would wait for this line for ever.
 main().catch(error=>{console.error(`${error instanceof Refusal?'REFUSED':'FAILED'}: ${error.message}`);process.exitCode=1;});
