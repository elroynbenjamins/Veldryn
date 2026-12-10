// Offline operator only. No public/admin route, no client impersonation,
// no new SQL function or database grants. Uses the existing gameplay handler.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {randomUUID,randomInt,createHash} from 'node:crypto';
const require=createRequire(import.meta.url);
const {gameplayHandler}=require('../backend/dist/online/backend/online/gameplay.js');
const {stopActivity,newGame,createCharacter}=require('../backend/dist/online/apps/mobile/src/core/game.js');
const project=process.env.LEGACY_DRAIN_PROJECT??'nyjwigipamnvpdvpauuv';
const production='nyjwigipamnvpdvpauuv',staging='iqfmmpvwanvvmxcftfxw';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const grantMode=process.env.LEGACY_DRAIN_GRANT_AUTHORITY;
const grantAuthority=grantMode==='true';
const xp=s=>s.skills?.find(x=>x.skillId==='exploration')?.xp;
const roster=s=>[s,...(s.otherCharacters??[])];
const queued=s=>[...(s.activityQueue??[]),...(s.character?.activityQueue??[])].some(a=>a.kind==='exploration');
const legacy=s=>roster(s).some(x=>x.activity?.kind==='exploration'||queued(x));
function checkLoaded(accountId,loaded){
 assert(uuid.test(accountId)&&loaded?.state?.character?.id===loaded.characterId&&uuid.test(loaded.characterId),'identity mismatch');
 assert(Number.isSafeInteger(loaded.version)&&Number.isSafeInteger(loaded.serverNow)&&Number.isSafeInteger(loaded.walletGold),'invalid snapshot');
 assert(loaded.state.activity?.kind==='exploration','no longer running legacy exploration');
 assert(!roster(loaded.state).some(queued)&&!roster(loaded.state).slice(1).some(s=>s.activity?.kind==='exploration'),'unexpected queued or parked exploration');
 assert(Number.isSafeInteger(xp(loaded.state))&&xp(loaded.state)>=0,'invalid exploration XP');
}
export async function planDrain(accountId,loaded,grants,readRpc){
 checkLoaded(accountId,loaded);
 let plan,failedRead=false,failedReadName='none',failedReadCode='none',lastRpc='none';
 const token=randomUUID();
 const commit=grants?'commit_online_game_ultra_luxe_v1':'commit_online_game_guild_pve_v1';
 const requestId='ops_legacy_drain_'+createHash('sha256').update(accountId+':'+loaded.version).digest('hex');
 const handler=gameplayHandler({
  authenticate:async value=>value===token?accountId:null,
  ultraLuxeGrantAuthority:grants,earlyStarterChoiceAuthority:true,
  randomId:randomUUID,randomRoll:()=>randomInt(0,4294967296)/4294967296,
  rpc:async(name,args)=>{
   lastRpc=name;
   if(name==='record_online_command_outcome_server_v1')return null;
   assert.equal(args.p_account_id,accountId,'operator account boundary');
   if(name===(grants?'load_online_game_ultra_luxe_v1':'load_online_game_server_v1'))return structuredClone(loaded);
   if(name===(grants?'read_online_game_receipt_ultra_luxe_v1':'read_online_game_receipt_server_v1'))return null;
   if(name==='guild_skill_effects_server_v1'||name==='winter_hearth_2026_bonus_windows_server_v1'){
    try{return await readRpc(name,accountId);}catch(error){failedRead=true;failedReadName=name;failedReadCode=/^management query HTTP \d{3} [a-z_-]+$/.test(error?.message)?error.message.replaceAll(' ','_').toLowerCase():'other';throw Error('required projection unavailable');}
   }
   if(name===commit){
    assert(!plan&&args.p_expected_version===loaded.version&&args.p_expected_gold===loaded.walletGold,'unexpected commit');
    assert(Array.isArray(args.p_contributions)&&args.p_contributions.length===0,'unrelated activity requires separate settlement');
    assert(!(args.p_response.guildProjectEffort?.length)&&!(args.p_response.guildPveEffort?.length),'unrelated guild effort requires separate settlement');
    let next=args.p_response.state;
    assert.equal(next.character?.id,loaded.characterId);
    // Canonical claim already settled all eligible elapsed time. Stop ONLY
    // legacy exploration, not a non-legacy activity advanced by the queue.
    if(next.activity?.kind==='exploration')next=stopActivity(next,loaded.serverNow);
    assert(!legacy(next),'legacy activity remains');
    assert(Number.isSafeInteger(xp(next))&&xp(next)>=xp(loaded.state),'XP regression');
    assert.equal(args.p_response.version,loaded.version+1);
    args={...args,p_response:{...args.p_response,state:next,activity:next.activity}};
    plan={rpc:commit,args,xpAwarded:xp(next)-xp(loaded.state)};
    return args.p_response;
   }
   throw Error('unexpected operator RPC');
  }
 });
 const response=await handler(new Request('https://operator.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({requestId,expectedVersion:loaded.version,command:{type:'claim',args:{}}})}));
 if(!response.ok||!plan||failedRead){
  const body=await response.clone().json().catch(()=>({}));
  const code=typeof body?.error==='string'&&/^[a-z_]{1,80}$/.test(body.error)?body.error:'unavailable';
  throw Error(`claim_status_${response.status}_plan_${Boolean(plan)}_projection_${failedReadName}_projection_code_${failedReadCode}_rpc_${lastRpc}_code_${code}`);
 }
 return plan;
}
async function selfTest(){
 const account='00000000-0000-4000-8000-000000000001',character='00000000-0000-4000-8000-000000000002';
 const state=createCharacter(newGame(0),'IRONWARDEN','Legacy QA');
 state.character.id=character;
 state.activity={kind:'exploration',targetId:'SCOUT_GREENFIELDS',startedAtMs:1000,lastClaimAtMs:1000};
 state.character.activityQueue=[{kind:'combat',targetId:'MOSS_RAT'}];
 const loaded={state,version:4,serverNow:601000,characterId:character,walletGold:state.character.gold,guildMember:false,communityProgress:{},frostfallRedeemWindow:null};
 const planned=await planDrain(account,loaded,false,async()=>{throw Error('unexpected projection');});
 assert(planned.xpAwarded>0,'legacy earned XP missing');
 assert.equal(planned.args.p_response.state.activity,null);
 assert.deepEqual(planned.args.p_response.state.character.activityQueue,state.character.activityQueue);
 assert.equal(state.activity.kind,'exploration','preview mutated input');
 await assert.rejects(()=>planDrain(account,{...loaded,state:{...state,activity:null}},false,async()=>null));
 console.log('PASS canonical claim, earned XP, legacy stop, non-legacy queue preservation and preview isolation');
}
// Optional direct, operator-owned PostgreSQL transport. No password on argv,
// no private query, output, or connection details printed. Require full TLS.
function directTransport(value,ca){
 let url;
 try{url=new URL(value);}catch{throw Error('direct database configuration invalid');}
 const host=url.hostname,user=decodeURIComponent(url.username),password=decodeURIComponent(url.password);
 const direct=host==='db.'+project+'.supabase.co'&&user==='postgres';
 const session=/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host)&&user==='postgres.'+project;
 if(!['postgres:','postgresql:'].includes(url.protocol)||!(direct||session)||!password||url.pathname!=='/postgres'||url.search||url.hash||!['','5432'].includes(url.port)||!ca||!existsSync(ca))throw Error('direct database configuration invalid');
 const env={...process.env,PGHOST:host,PGPORT:'5432',PGDATABASE:'postgres',PGUSER:user,PGPASSWORD:password,PGSSLMODE:'verify-full',PGSSLROOTCERT:ca,PGCONNECT_TIMEOUT:'10',PGOPTIONS:'-c statement_timeout=60000 -c lock_timeout=5000'};
 // Never inherit a connection service or a different TLS server name.
 for(const k of ['PGHOSTADDR','PGSERVICE','PGSERVICEFILE','PGPASSFILE','PGSSLCERT','PGSSLKEY','PGSSLCRL','PGSSLCRLDIR'])delete env[k];
 delete env.LEGACY_DRAIN_DATABASE_URL;delete env.SUPABASE_ACCESS_TOKEN;
 const literal=v=>v===null?'NULL':"convert_from(decode('"+Buffer.from(String(v),'utf8').toString('hex')+"','hex'),'UTF8')";
 return async(query,parameters=[],readOnly=true)=>{
  const bound=query.replace(/\$(\d+)/g,(_,n)=>{
   if(Number(n)<1||Number(n)>parameters.length)throw Error('direct query parameters invalid');
   return literal(parameters[Number(n)-1]);
  });
  // The load RPC is intentionally wrapped in a rollback transaction by its caller.
  // All other reads return a JSON array; commit responses are wrapped identically.
  let command;
  if(/^begin; /i.test(bound)&&/; rollback;$/i.test(bound)){
   const inner=bound.slice(7,-11);
   command="begin; select coalesce(json_agg(q),'[]'::json) from ("+inner+") q; rollback;";
  }else{
   if(!/^select /i.test(bound))throw Error('direct query shape invalid');
   command=(readOnly?"begin read only; ":"begin; ")+"select coalesce(json_agg(q),'[]'::json) from ("+bound.replace(/;$/,'')+") q; commit;";
  }
  const raw=await new Promise((resolve,reject)=>{
   const child=spawn('psql',['-X','-q','-A','-t','-v','ON_ERROR_STOP=1'],{env,stdio:['pipe','pipe','pipe'],windowsHide:true});
   const chunks=[];let size=0;
   const timer=setTimeout(()=>{child.kill();reject(Error('direct database timeout'));},75_000);
   child.stdout.on('data',chunk=>{size+=chunk.length;if(size>16*1024*1024){child.kill();reject(Error('direct database response too large'));}else chunks.push(chunk);});
   // Drain stderr, never print SQL or server error detail containing player data.
   child.stderr.resume();child.stdin.on('error',()=>{});
   child.on('error',()=>{clearTimeout(timer);reject(Error('direct database client unavailable'));});
   child.on('close',code=>{clearTimeout(timer);if(code===0)resolve(Buffer.concat(chunks).toString('utf8').trim());else reject(Error('direct database query failed'));});
   child.stdin.end(command+'\n');
  });
  let rows;try{rows=JSON.parse(raw);}catch{throw Error('unexpected direct database response');}
  if(!Array.isArray(rows))throw Error('unexpected direct database response');
  return rows;
 };
}

async function run(){
 let stage='start',index=0;
 try{
 const apply=process.argv.includes('--apply');
 assert([production,staging].includes(project),'unexpected project');
 const directUrl=process.env.LEGACY_DRAIN_DATABASE_URL?.trim();
 const direct=directUrl?directTransport(directUrl,process.env.LEGACY_DRAIN_DATABASE_CA_FILE):undefined;
 if(!direct&&!process.env.SUPABASE_ACCESS_TOKEN?.trim())throw Error('management token not configured');
 if(apply){
  assert(grantMode==='true'||grantMode==='false','match deployed ULTRA_LUXE_GRANT_AUTHORITY first');
  assert.equal(process.env.LEGACY_DRAIN_CONFIRM,'SETTLE_EXISTING_EXPLORATION_'+project,'explicit project confirmation required');
 }
 const api='https://api.supabase.com/v1/projects/'+project+'/database/query';
 async function sql(query,parameters=[],read_only=true){
  if(direct)return direct(query,parameters,read_only);
  // The Management API query endpoint takes SQL text, not positional bindings.
  // Encode values as UTF-8 hex literals so no player payload becomes SQL syntax.
  const bound=query.replace(/\$(\d+)/g,(_,n)=>{
   if(Number(n)<1||Number(n)>parameters.length)throw Error('management query parameter invalid');
   const value=parameters[Number(n)-1];
   return value===null?'NULL':"convert_from(decode('"+Buffer.from(String(value),'utf8').toString('hex')+"','hex'),'UTF8')";
  });
  const res=await fetch(api,{method:'POST',headers:{Authorization:'Bearer '+process.env.SUPABASE_ACCESS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({query:bound,read_only}),signal:AbortSignal.timeout(60000)});
  if(!res.ok){
   const detail=(await res.text()).toLowerCase();
   const denied=detail.match(/permission denied for (table|relation|function|schema) ([a-z0-9_]+)/);
   const reason=denied?`permission_denied_${denied[1]}_${denied[2]}`:['permission denied','cannot execute','invalid input syntax','does not exist','statement timeout','syntax error','read-only','read only','not authorized','unsupported','invalid query'].find(x=>detail.includes(x))?.replaceAll(' ','_')??'other';
   throw Error('management query HTTP '+res.status+' '+reason);
  }
  const rows=await res.json();
  if(!Array.isArray(rows))throw Error('unexpected management response');
  return rows;
 }
 const list=()=>sql("select account_id::text as account_id,revision from public.online_game_states where state#>>'{activity,kind}'='exploration' order by account_id");
 console.log((direct?'Direct TLS database connection':'Management token')+' configured; reading aggregate settlement scope');
 const rows=await list();
 console.log(JSON.stringify({candidateAccounts:rows.length}));
 assert(rows.length<=100,'unexpected scope');
 if(apply)assert.equal(rows.length,Number(process.env.LEGACY_DRAIN_EXPECTED_ACCOUNTS),'scope changed; preview again');
 const plans=[];
 for(const row of rows){
  index++;stage='load';
  const id=row.account_id;assert(uuid.test(id));
  // Existing load RPC performs an INSERT ON CONFLICT DO NOTHING. Roll the
  // transaction back even for existing accounts so preview never persists.
  const fn=grantAuthority?'load_online_game_ultra_luxe_v1':'load_online_game_server_v1';
  const loaded=(await sql("begin; select public."+fn+"('"+id+"'::uuid) as value from public.online_game_states where account_id='"+id+"'::uuid and state#>>'{activity,kind}'='exploration'; rollback;",[],false))[0]?.value;
  assert(loaded&&loaded.version===Number(row.revision),'scope changed during preview');
  stage='plan';
  // Service-only projection functions require the trusted management query role;
  // the Management API read_only role cannot execute them.
  const planned=await planDrain(id,loaded,grantAuthority,async(name,a)=>(await sql('select public.'+name+'($1::uuid) as value',[a],false))[0]?.value);
  plans.push(planned);
 }
 console.log(JSON.stringify({mode:apply?'apply':'preview',accounts:plans.length,explorationXp:plans.reduce((n,p)=>n+p.xpAwarded,0),grantAuthority,grantAuthorityConfirmed:grantMode==='true'||grantMode==='false'}));
 if(!apply)return;
 let committed=0;
 for(const p of plans){
  const a=p.args;
  const params=[a.p_account_id,a.p_expected_version,a.p_expected_gold,a.p_request_id,a.p_request_hash,JSON.stringify(a.p_response),JSON.stringify(a.p_contributions)];
  let query='select public.'+p.rpc+'($1::uuid,$2::bigint,$3::bigint,$4::text,$5::text,$6::jsonb,$7::jsonb';
  if(grantAuthority){params.push(JSON.stringify(a.p_expected_grants));query+=',$8::jsonb';}
  const out=(await sql(query+') as value',params,false))[0]?.value;
  assert(out?.state&&!legacy(out.state)&&out.version===a.p_expected_version+1,'commit verification failed');
  committed++;
 }
 console.log(JSON.stringify({committed,remaining:(await list()).length}));
 }catch(error){
  const message=error instanceof Error?error.message:'';
  const safe=/^claim_status_\d+_plan_(?:true|false)_projection_[a-z0-9_]+_rpc_[a-z0-9_]+_code_[a-z_]+$/.test(message)?message:'other';
  console.error(JSON.stringify({diagnosticStage:stage,diagnosticIndex:index,diagnosticCode:safe}));
  throw error;
 }
}
if(process.argv.includes('--self-test'))await selfTest();else await run().catch(error=>{
 // Never log a private save, account identifier, SQL response or secret.
 console.error('Legacy drain stopped; recheck current counts before retry. '+(/^(management token not configured|management query HTTP \d{3}|unexpected management response|direct database (?:configuration invalid|timeout|response too large|client unavailable|query failed)|unexpected direct database response)$/.test(error?.message)?error.message:'guard or settlement failed'));
 process.exitCode=1;
});
