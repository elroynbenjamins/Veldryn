/** Protected production operator: close only Scouting's gate, keep custody on,
 * apply the checked-in curve, then reopen after deploying matching Edge bytes.
 * No player assignment, raw XP, inventory, or entitlement is modified. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
const project='nyjwigipamnvpdvpauuv';
const token=process.env.SUPABASE_ACCESS_TOKEN;
const dir=process.env.SCOUTING_ROLLBACK_DIR;
assert(token&&dir&&process.env.SCOUTING_ROTATING_CONFIRM==='ACTIVATE_ROTATING_SCOUTING_BOARD','operator confirmation required');
const file=join(dir,'curve-rollback.json');
async function query(sql,read_only=false,stage='transaction'){
 const response=await fetch('https://api.supabase.com/v1/projects/'+project+'/database/query',{
  method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:JSON.stringify({query:sql,read_only}),signal:AbortSignal.timeout(60000)
 });
 if(!response.ok){
  // Do not dump SQL, connection strings or arbitrary server error bodies to logs.
  let category='unknown';
  try{
   const detail=await response.json();
   const message=String(detail.message??detail.error??'');
   if(/permission denied|42501/i.test(message))category='permission_denied';
   else if(/lock timeout|55P03/i.test(message))category='lock_timeout';
   else if(/statement timeout|57014/i.test(message))category='statement_timeout';
   else if(/syntax error|42601/i.test(message))category='sql_syntax';
  }catch{}
  throw Error('management query failed: '+stage+' HTTP '+response.status+' ('+category+')');
 }
 const rows=await response.json();assert(Array.isArray(rows),'management query result');return rows;
}
// The Management API's read-only role lacks EXECUTE on the internal curve
// function. This protected, explicitly confirmed administrator workflow already
// needs database-write access. Use that same operator connection for the three
// fixed SELECT probes, without granting the read-only or player roles access.
const one=async sql=>{
 assert(/^select\s/i.test(sql.trim()),'operator probe must be SELECT');
 const stage=sql.includes('pg_get_functiondef')?'capture_curve':sql.includes('xp_identity')?'audit':'gate_preflight';
 const rows=await query(sql,false,stage);assert.equal(rows.length,1);return rows[0];
};
const lock="select pg_advisory_xact_lock(hashtextextended('scouting-hosted-cutover-v1',0));";
const gateSql="select g.phase,g.gates_passed,r.released,r.policy_version,public.scouting_skill_level_from_xp_v1(730612) as sample_level from private.scouting_hosted_cutover_v1 g cross join public.scouting_runtime_config_v1 r where g.singleton and r.singleton";
const auditSql=`select count(*)::text as accounts,coalesce(sum(xp),0)::text as total_xp,
 count(*) filter(where level<>public.scouting_skill_level_from_xp_v1(xp))::text as mismatches,
 md5(coalesce(string_agg(md5(jsonb_build_array(account_id,xp,credited_discovery_ids,retained_slots,source_character_ids,migrated_at)::text),'' order by account_id),'')) as xp_identity,
 (select count(*)::text from public.scouting_assignments_v1) as assignments,
 (select count(*)::text from public.scouting_claims_v1) as claims,
 (select md5(coalesce(string_agg(md5(payload::text),'' order by account_id),'')) from private.scouting_full_history_v1) as history_identity
 from public.account_exploration_v1`;
function validGate(g,open){assert.equal(g.phase,'scouting');assert.equal(g.gates_passed,open);assert.equal(g.released,true);assert.equal(g.policy_version,'full-scouting-hosted-v1');}
const gateCheck=(open)=>`do $guard$ begin if not exists(
 select 1 from private.scouting_hosted_cutover_v1 g cross join public.scouting_runtime_config_v1 r
 where g.singleton and r.singleton and g.phase='scouting' and g.gates_passed=${open} and r.released and r.policy_version='full-scouting-hosted-v1'
 ) then raise exception 'SCOUTING_ROTATING_GATE_DRIFT';end if;end $guard$;`;
const noMismatch="do $guard$ begin if exists(select 1 from public.account_exploration_v1 where level<>public.scouting_skill_level_from_xp_v1(xp)) then raise exception 'SCOUTING_CURVE_MISMATCH';end if;end $guard$;";
const mode=process.argv[2];
if(mode==='close-rebase'){
 assert(!existsSync(file),'rollback capture already exists');
 const gate=await one(gateSql);validGate(gate,true);assert([27,47].includes(gate.sample_level),'unexpected existing curve');
 const def=(await one("select pg_get_functiondef('public.scouting_skill_level_from_xp_v1(bigint)'::regprocedure) as definition")).definition;
 assert(typeof def==='string'&&def.includes('scouting_skill_level_from_xp_v1'),'old curve capture');
 writeFileSync(file,JSON.stringify({gate,definition:def}),{mode:0o600,flag:'wx'});
 const sql=readFileSync(new URL('../backend/supabase/release-candidates/account-exploration-xp-curve-v2.sql',import.meta.url),'utf8');
 const anchor='lock table public.account_exploration_v1 in access exclusive mode;';
 assert(sql.includes(anchor)&&/commit;\s*$/i.test(sql),'reviewed migration structure changed');
 const rebase=sql.replace('begin;\n',"begin;\nset local lock_timeout='3s'; set local statement_timeout='15s';\n").replace(anchor,anchor+'\n'+gateCheck(true)+
  "\nupdate private.scouting_hosted_cutover_v1 set gates_passed=false where singleton;\n"+
  "create temporary table scouting_rebase_before on commit drop as select account_id,xp,credited_discovery_ids,retained_slots,source_character_ids,migrated_at from public.account_exploration_v1;")
 .replace(/commit;\s*$/i,`do $guard$ begin
 if public.scouting_skill_level_from_xp_v1(730612)<>27 or public.scouting_skill_level_from_xp_v1(25324141)<>100 then raise exception 'SCOUTING_CURVE_WRONG';end if;
 if exists((select account_id,xp,credited_discovery_ids,retained_slots,source_character_ids,migrated_at from public.account_exploration_v1 except select * from scouting_rebase_before) union all (select * from scouting_rebase_before except select account_id,xp,credited_discovery_ids,retained_slots,source_character_ids,migrated_at from public.account_exploration_v1)) then raise exception 'SCOUTING_EARNED_DATA_CHANGED';end if;
 end $guard$;\n${noMismatch}\ncommit;`);
 // A previous successful cutover may only need a corrected Edge bundle.
 // Do not rewrite the curve or level rows when the live curve is already new.
 if(gate.sample_level===27){
  await query("begin;set local lock_timeout='3s';set local statement_timeout='15s';"+lock+gateCheck(true)+noMismatch+"update private.scouting_hosted_cutover_v1 set gates_passed=false where singleton;commit;",false,'close_existing_curve');
 }else await query(rebase,false,'close_rebase');
 const closed=await one(gateSql);validGate(closed,false);assert.equal(closed.sample_level,27);
 const audit=await one(auditSql);assert.equal(audit.mismatches,'0');
 writeFileSync(file,JSON.stringify({gate,definition:def,audit}),{mode:0o600});
 console.log(JSON.stringify({scoutingPaused:true,accounts:audit.accounts,totalXp:audit.total_xp,assignments:audit.assignments,claims:audit.claims}));
}else if(mode==='open'){
 const saved=JSON.parse(readFileSync(file,'utf8'));const gate=await one(gateSql);validGate(gate,false);
 assert.equal(gate.sample_level,27);assert.deepEqual(await one(auditSql),saved.audit,'Scouting data changed during closed window');
 await query('begin;'+lock+gateCheck(false)+noMismatch+"update private.scouting_hosted_cutover_v1 set gates_passed=true where singleton;commit;",false);
 validGate(await one(gateSql),true);console.log('Scouting gate reopened on new curve');
}else if(mode==='can-rollback'){
 const saved=JSON.parse(readFileSync(file,'utf8'));const gate=await one(gateSql);validGate(gate,false);
 assert(saved.audit,'unconfirmed cutover requires operator inspection');assert.deepEqual(await one(auditSql),saved.audit,'cannot rollback after data changes');
}else if(mode==='rollback'){
 const saved=JSON.parse(readFileSync(file,'utf8'));const gate=await one(gateSql);validGate(gate,false);
 assert(saved.audit);assert.deepEqual(await one(auditSql),saved.audit,'cannot rollback after data changes');
 await query('begin;'+lock+gateCheck(false)+'lock table public.account_exploration_v1 in access exclusive mode;'+saved.definition.trim().replace(/;?$/,';')+
 "update public.account_exploration_v1 set level=public.scouting_skill_level_from_xp_v1(xp),updated_at=now() where level<>public.scouting_skill_level_from_xp_v1(xp);"+noMismatch+
 "update private.scouting_hosted_cutover_v1 set gates_passed=true where singleton;commit;",false);
 const restored=await one(gateSql);validGate(restored,true);assert.equal(restored.sample_level,saved.gate.sample_level);
 console.log('Previous Scouting curve and gate restored');
}else throw Error('unsupported operator mode');
