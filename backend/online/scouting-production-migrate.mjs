/** Offline production-only canonical migration operator. Never advance phase. */
import {openScoutingProductionPool} from './scouting-production-pool.mjs';
import {createScoutingHostedDatabaseCandidate} from './scouting-hosted-db-candidate';
import {migrateCanonicalScoutingReview} from './scouting-canonical-migration-review';
const env=name=>Deno.env.get(name);
const project='https://nyjwigipamnvpdvpauuv.supabase.co';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
let pool;
let migrated=0,existing=0;
try{
 if(env('SUPABASE_URL')!==project||env('SCOUTING_PRODUCTION_MIGRATION_CONFIRM')!=='MIGRATE_DRAINED_PRODUCTION_ACCOUNTS')throw Error('migration_operator_preflight');
 const file=env('SCOUTING_PRODUCTION_MIGRATION_IDS_FILE');
 if(!file)throw Error('migration_operator_scope');
 const ids=JSON.parse(await Deno.readTextFile(file));
 if(!Array.isArray(ids)||ids.length===0||ids.length>10000||ids.some(id=>typeof id!=='string'||!uuid.test(id))||new Set(ids).size!==ids.length)throw Error('migration_operator_scope');
 const url=env('SCOUTING_PRODUCTION_DATABASE_URL'),ca=env('SCOUTING_PRODUCTION_DATABASE_CA');
 if(!url||!ca)throw Error('migration_operator_credentials');
 pool=await openScoutingProductionPool(url,ca);
 for(const id of ids){
  const db=createScoutingHostedDatabaseCandidate(pool.forAccount(id),'production');
  const migrate=()=>db.transaction(async sql=>{
   await sql.query("select pg_advisory_xact_lock_shared(hashtextextended('scouting-hosted-cutover-v1',0))");
   const rows=(await sql.query("select g.phase,g.gates_passed,r.released,private.scouting_production_account_v1()::text as account_id from private.scouting_hosted_cutover_v1 g cross join public.scouting_runtime_config_v1 r where g.singleton and r.singleton")).rows;
   if(rows.length!==1||rows[0].phase!=='drain'||rows[0].gates_passed!==false||rows[0].released!==false||rows[0].account_id!==id)throw Error('migration_operator_gate_closed');
   return migrateCanonicalScoutingReview(sql,id,'hosted-drain');
  });
  const result=await migrate(),again=await migrate();
  if(!again.alreadyMigrated||again.xp!==result.xp||again.retainedSlots!==result.retainedSlots||again.characters!==result.characters)throw Error('migration_operator_replay');
  if(result.alreadyMigrated)existing++;else migrated++;
 }
 console.log(JSON.stringify({migrated,existing,phase:'drain',activated:false}));
}catch(error){
 const message=error instanceof Error?error.message:'';
 const name=error instanceof Error&&/^[A-Za-z]{1,40}$/.test(error.name)?error.name:'Error';
 const rawCode=error&&typeof error==='object'&&'code' in error?String(error.code):'';
 const code=/^[A-Z0-9_]{2,30}$/.test(rawCode)?rawCode:undefined;
 const category=/Requires (?:env|read|net) access|PermissionDenied/i.test(message)?'runtime_permission':/certificate|self.signed|tls|ssl/i.test(message)?'tls':/password authentication|authentication failed/i.test(message)?'database_auth':/module not found|cannot resolve/i.test(message)?'module':'other';
 console.error(JSON.stringify({migrated,existing,error:/^(migration_operator_[a-z_]+|scouting_migration_[a-z_]+)$/.test(message)?message:'migration_operator_failed',name,code,category}));
 Deno.exitCode=1;
}finally{if(pool)await pool.close();}
