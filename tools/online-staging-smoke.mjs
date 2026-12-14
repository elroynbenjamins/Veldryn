import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {preflightIndependentIosPolicy} from './ios-staging-policy-preflight.mjs';
/**
 * Live staging smoke for the authoritative gameplay Edge Function.
 *
 * This intentionally requires a dedicated test account and an explicit opt-in:
 * it performs one no-op settings write, then repeats the exact receipt to prove
 * that the deployed idempotency path is live. Never point it at a player account.
 */
const required=['ONLINE_SMOKE_SUPABASE_URL','ONLINE_SMOKE_SUPABASE_ANON_KEY','ONLINE_SMOKE_EMAIL','ONLINE_SMOKE_PASSWORD'];
const missing=required.filter(key=>!process.env[key]);
if(process.env.ONLINE_SMOKE_CONFIRM!=='I_UNDERSTAND_STAGING_WRITES'){
  throw new Error('Refusing live smoke write. Set ONLINE_SMOKE_CONFIRM=I_UNDERSTAND_STAGING_WRITES for a dedicated staging account.');
}
if(missing.length)throw new Error(`Missing staging smoke configuration: ${missing.join(', ')}`);

// Pin smoke writes to the configured staging project: confirmation alone is not enough.
const stagingConfig=JSON.parse(readFileSync(new URL('../apps/mobile/eas.json',import.meta.url),'utf8')).build.staging.env;
const configuredUrl=new URL(process.env.ONLINE_SMOKE_SUPABASE_URL);
const expectedStagingUrl=new URL(stagingConfig.EXPO_PUBLIC_SUPABASE_URL);
if(configuredUrl.origin!==expectedStagingUrl.origin||configuredUrl.pathname!=='/'||configuredUrl.search||configuredUrl.hash){
  throw new Error('Refusing live smoke: ONLINE_SMOKE_SUPABASE_URL must match the configured staging project origin.');
}
const base=configuredUrl.origin;
const candidateSuffix=process.env.ONLINE_SMOKE_CANDIDATE_SUFFIX;
if(candidateSuffix!==undefined&&(!/^[a-f0-9]{12}-[0-9]{1,15}-[0-9]{1,3}$/.test(candidateSuffix)||!process.env.ONLINE_SMOKE_ACCOUNT_ID))throw Error('Candidate smoke requires a valid isolated suffix and dedicated account ID.');
if(candidateSuffix&&base!=='https://iqfmmpvwanvvmxcftfxw.supabase.co')throw Error('Candidate smoke requires the pinned staging origin.');
function candidateEndpoint(endpoint){
  if(!candidateSuffix)return endpoint;
  if(endpoint==='gameplay'||endpoint.startsWith('gameplay?'))return `gameplay-qa-${candidateSuffix}${endpoint.slice('gameplay'.length)}`;
  if(endpoint.startsWith('coop/'))return `coop-qa-${candidateSuffix}/${endpoint}`;
  throw Error('Unsupported candidate route');
}
const anonKey=process.env.ONLINE_SMOKE_SUPABASE_ANON_KEY;
const appConfig=JSON.parse(readFileSync(new URL('../apps/mobile/app.json',import.meta.url),'utf8'));
const appVersion=(process.env.ONLINE_SMOKE_APP_VERSION??appConfig.expo.version).trim();
if(!(appVersion.split('.').length===3&&appVersion.split('.').every(part=>part.length>0&&Number.isSafeInteger(Number(part))&&String(Number(part))===part)))throw new Error('Invalid Android version for staging smoke.');
if(candidateSuffix)await preflightIndependentIosPolicy({origin:base,anonKey,version:appVersion});
const headers={apikey:anonKey,'Content-Type':'application/json'};
const response=await fetch(`${base}/auth/v1/token?grant_type=password`,{method:'POST',headers,body:JSON.stringify({email:process.env.ONLINE_SMOKE_EMAIL,password:process.env.ONLINE_SMOKE_PASSWORD})});
const session=await response.json();
if(!response.ok||typeof session.access_token!=='string'||typeof session.user?.id!=='string')throw new Error(`Staging authentication failed: ${session.error_description??session.message??response.status}`);

if(candidateSuffix&&session.user.id!==process.env.ONLINE_SMOKE_ACCOUNT_ID)throw Error('Candidate smoke account identity mismatch.');

const gameplayHeaders={...headers,Authorization:`Bearer ${session.access_token}`,'x-app-version':appVersion,'x-app-platform':'android'};
async function edge(endpoint,method,body){
  const result=await fetch(`${base}/functions/v1/${candidateEndpoint(endpoint)}`,{method,headers:gameplayHeaders,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
  let payload;
  try{payload=await result.json();}catch{throw new Error(`Staging ${endpoint} ${method} returned a non-JSON response (${result.status}).`);}
  if(!result.ok)throw new Error(`Staging ${endpoint} ${method} failed (${result.status}): ${payload.error??payload.message??'unknown error'}`);
  return payload;
}
const gameplay=(method,body)=>edge('gameplay',method,body);


// Optional pre-release private-route rehearsal. Dedicated authenticated staging
// account only; never simulate dates or insert release attestations. No grants.
const sealedRemembrance=process.env.ONLINE_SMOKE_REMEMBRANCE_SEALED==='true';
async function checkSealedRemembrance(){
  for(const view of ['remembrance','remembrance-archive']){
    // A client-supplied account id must never select another identity.
    const path='gameplay?view='+view+'&accountId=00000000-0000-4000-8000-000000000000';
    const result=await fetch(`${base}/functions/v1/${candidateEndpoint(path)}`,{headers:gameplayHeaders,signal:AbortSignal.timeout(20000)});
    if(!result.ok)throw Error('Sealed Remembrance '+view+' returned HTTP '+result.status);
    if(!/no-store/i.test(result.headers.get('cache-control')??''))throw Error('Private Remembrance response must not be cached');
    const payload=await result.json();
    if(payload.accountId!==session.user.id||payload.view!==null)throw Error('Sealed Remembrance account scope or release gate failed: '+view);
    const denied=await fetch(`${base}/functions/v1/${candidateEndpoint(path)}`,{method:'POST',headers:gameplayHeaders,body:'{}',signal:AbortSignal.timeout(20000)});
    if(denied.status!==405)throw Error('Private Remembrance route accepted a write: '+view);
  }
  console.log('PASS: authenticated Remembrance routes sealed, account-scoped, no-store and GET-only');
}
if(sealedRemembrance)await checkSealedRemembrance();

if(candidateSuffix){
  // The aliases retain the canonical /coop/<route> suffix. The functions
  // authenticate internally just like the current canonical deployment.
  for(const endpoint of ['gameplay','coop/entry']){
    const denied=await fetch(`${base}/functions/v1/${candidateEndpoint(endpoint)}`,{headers,signal:AbortSignal.timeout(20000)});
    if(denied.status!==401)throw Error('Unauthenticated candidate route did not reject: '+endpoint);
  }
  console.log('PASS: isolated candidate routes reject unauthenticated access');
}
// The protected alias rehearsal must also prove the pinned iOS version can
// read both authenticated endpoints before any gameplay mutation is attempted.
// Use the same dedicated account; no second settings write or receipt.
async function probeIosCandidateRead({read,accountId}){
  const snapshot=await read('gameplay');
  if(snapshot?.accountId!==accountId||!snapshot.state?.character||!Number.isSafeInteger(snapshot.version)||snapshot.version<0)
    throw Error('iOS candidate gameplay snapshot invalid');
  const entry=await read('coop/entry');
  if(!Number.isSafeInteger(entry?.gameVersion)||entry.gameVersion<0||!Number.isFinite(entry.serverNow)||!Array.isArray(entry.dungeons)||!Array.isArray(entry.loadouts))
    throw Error('iOS candidate co-op projection invalid');
}
if(candidateSuffix){
  const iosHeaders={...gameplayHeaders,'x-app-platform':'ios'};
  await probeIosCandidateRead({accountId:session.user.id,read:async endpoint=>{
    const result=await fetch(`${base}/functions/v1/${candidateEndpoint(endpoint)}`,{method:'GET',headers:iosHeaders,signal:AbortSignal.timeout(20000)});
    if(!result.ok)throw Error('iOS candidate read failed: '+endpoint+' HTTP '+result.status);
    return result.json();
  }});
  console.log('PASS: authenticated iOS candidate gameplay and co-op reads with pinned app version');
}
const skillExpectation=process.env.ONLINE_SMOKE_COMPACT_SKILL_EXPECTATION??'ignore';
if(!['ignore','required','paused'].includes(skillExpectation))throw Error('Invalid compact skill expectation');
if(skillExpectation!=='ignore'&&process.env.ONLINE_SMOKE_GAMEPLAY_LOOP!=='true')throw Error('Compact skill validation requires the full gameplay loop');
const before=await gameplay('GET');
if(before.accountId!==session.user.id||!before.state||!Number.isSafeInteger(before.version))throw new Error('Gameplay read returned an invalid account-scoped snapshot.');
if(before.state.activity)throw new Error('Dedicated smoke account must be idle before the settings idempotency check.');
if(!before.state.character)throw new Error('Dedicated staging smoke account needs a character for co-op entry verification.');
if(skillExpectation!=='ignore'){
  const tree=before.confirmedTreeV2;
  if(!tree||tree.accountId!==session.user.id||tree.characterId!==before.state.character.id||tree.gameRevision!==before.version||!Object.values(tree.effects??{}).some(v=>typeof v==='number'&&v!==0))throw Error('Dedicated staging character needs an active nonempty saved Stat Tree');
  if((before.state.character.activityQueue??[]).length)throw Error('Dedicated staging character must have an empty queue');
}
const request={requestId:`staging-smoke-${Date.now()}-${Math.random().toString(36).slice(2,10)}`,expectedVersion:before.version,command:{type:'settings',args:{settings:before.state.settings}}};
const committed=await gameplay('POST',request);
const retried=await gameplay('POST',request);
if(committed.accountId!==session.user.id||committed.version!==before.version+1)throw new Error('No-op settings write did not commit exactly one version.');
if(retried.version!==committed.version||JSON.stringify(retried)!==JSON.stringify(committed))throw new Error('Repeated gameplay receipt was not idempotent.');
const entry=await edge('coop/entry','GET');
if(!Number.isSafeInteger(entry.gameVersion)||!Number.isFinite(entry.serverNow)||!Array.isArray(entry.dungeons)||!Array.isArray(entry.loadouts))throw new Error('Co-op entry returned an invalid authenticated dungeon projection.');
// Co-op saved skills. With COOP_SKILL_TREE_AUTHORITY armed against a real
// compiler, entry must compile the same saved selection gameplay froze. Against
// the isolation shim coop-loadout raises coop_saved_skills_unavailable (409),
// which edge() above has already turned into a failure, so reaching this point
// is itself the first half of the check.
const coopSkills=process.env.ONLINE_SMOKE_COOP_SKILLS??'ignore';
if(!['ignore','required','paused'].includes(coopSkills))throw new Error('ONLINE_SMOKE_COOP_SKILLS must be ignore, required or paused.');
const coopChecks=[];
if(coopSkills!=='ignore'){
  const loadout=entry.loadouts[0];
  if(!loadout)throw new Error('Co-op entry returned no loadout for the dedicated QA character.');
  if(coopSkills==='required'){
    const saved=before.confirmedTreeV2?.skills;
    if(!saved||!Array.isArray(saved.activeSkills)||!saved.activeSkills.length)throw new Error('Dedicated QA character has no saved skill selection for co-op to compile.');
    if(!Array.isArray(loadout.skills)||loadout.skills.length<saved.activeSkills.length)throw new Error('Co-op entry projected fewer abilities than the saved selection holds.');
    if(!loadout.ready||loadout.status!=='verified')throw new Error('Compiled co-op loadout is not verified: '+JSON.stringify(loadout.failures??[]));
    // A compiled loadout that cannot be scored would still project names.
    for(const key of ['maxHp','attackPower','defense'])
      if(!Number.isFinite(loadout.effectiveStats?.[key])||loadout.effectiveStats[key]<=0)throw new Error('Compiled co-op loadout has no usable '+key+'.');
    // The same request twice must project the identical loadout: the compiler
    // runs per read, so a non-deterministic one would show up here.
    const again=await edge('coop/entry','GET');
    if(JSON.stringify(again.loadouts)!==JSON.stringify(entry.loadouts))throw new Error('Co-op entry compiled two different loadouts for one saved selection.');
    console.log(JSON.stringify({coopSavedSkills:{savedActiveSkills:saved.activeSkills.length,projectedAbilities:loadout.skills,status:loadout.status,effectiveLevel:loadout.effectiveLevel}}));
    coopChecks.push('coop_saved_skills_compiled','coop_entry_deterministic');
  }else coopChecks.push('coop_entry_without_skill_authority');
}
if(candidateSuffix){
  const timings={canonical:[],candidate:[]};
  // Interleave bounded reads on the same dedicated account. This is a
  // descriptive gameplay GET comparison, not a Q-mode or load benchmark.
  for(let i=0;i<6;i++)for(const target of i%2?['candidate','canonical']:['canonical','candidate']){
    const endpoint=target==='candidate'?candidateEndpoint('gameplay'):'gameplay';
    const start=performance.now();
    const res=await fetch(`${base}/functions/v1/${endpoint}`,{headers:gameplayHeaders,signal:AbortSignal.timeout(20000)});
    const data=await res.json();
    if(!res.ok||data.accountId!==session.user.id||!Number.isSafeInteger(data.version))throw Error('Invalid latency sample: '+target);
    timings[target].push(Math.round(performance.now()-start));
  }
  const median=values=>{const sorted=[...values].sort((a,b)=>a-b);return (sorted[2]+sorted[3])/2;};
  console.log(JSON.stringify({candidateSuffix,gameplayGetSamplesMs:timings,medianMs:{canonical:median(timings.canonical),candidate:median(timings.candidate)},scope:'six interleaved dedicated-account GET samples per target, not a Q-mode benchmark'}));
}
// Optional gameplay-loop rehearsal for a release candidate: hunt, settle, queue
// and stop on the dedicated account, through the same authoritative commands a
// client sends. Checks invariants only; engine parity is proven separately by
// tools/verify-gameplay-edge.mjs. Leaves the account idle with an empty queue.
const gameplayLoop=process.env.ONLINE_SMOKE_GAMEPLAY_LOOP==='true';
const loopChecks=[];
if(gameplayLoop){
  const huntId=process.env.ONLINE_SMOKE_HUNT_ID??'MOSS_RAT';
  if(!/^[A-Z0-9_]{2,64}$/.test(huntId))throw new Error('Invalid ONLINE_SMOKE_HUNT_ID.');
  const waitSeconds=Number(process.env.ONLINE_SMOKE_HUNT_SECONDS??'60');
  if(!Number.isSafeInteger(waitSeconds)||waitSeconds<20||waitSeconds>600)throw new Error('ONLINE_SMOKE_HUNT_SECONDS must be 20-600.');
  let version=committed.version,sequence=0;
  const send=async command=>{
    const body={requestId:`staging-loop-${Date.now()}-${sequence++}-${Math.random().toString(36).slice(2,10)}`,expectedVersion:version,command};
    const result=await gameplay('POST',body);
    if(result.accountId!==session.user.id||result.version!==version+1)throw new Error(`Gameplay loop ${command.type} did not commit exactly one version.`);
    version=result.version;
    return {result,body};
  };
  const character=state=>state.character??{};
  const start=await send({type:'start',args:{kind:'combat',id:huntId}});
  const started=start.result;
  if(started.state.activity?.kind!=='combat'||started.state.activity.targetId!==huntId)throw new Error('Hunt did not start on the requested enemy.');
  if(skillExpectation!=='ignore'){
    const frozen=started.state.activity.soloHuntTreeV2;
    if(!frozen)throw Error('Combat start lost the authoritative Stat Tree snapshot');
    assert.equal(frozen.buildRevision,before.confirmedTreeV2.buildRevision);
    assert.deepEqual(frozen.effects,before.confirmedTreeV2.effects);
    const compact=frozen.compactSkills;
    if(skillExpectation==='required'){
      if(!compact||!Array.isArray(compact.selectedIds)||new Set(compact.selectedIds).size!==3||!Array.isArray(compact.unresolved)||compact.unresolved.length)throw Error('Dedicated QA character must have three supported, compiled skills');
    }else if(compact!==undefined)throw Error('Paused skill authority must not freeze a compact skill profile');
    const startReplay=await gameplay('POST',start.body);
    assert.deepEqual(startReplay,started,'Starting combat twice with the exact request must replay one receipt');
    loopChecks.push('stat_tree_frozen','start_idempotent',skillExpectation==='required'?'three_selected_skills_frozen':'compact_skills_paused');
  }
  loopChecks.push('hunt_start');
  const queued=(await send({type:'queue_add',args:{kind:'combat',id:huntId}})).result;
  if(!Array.isArray(queued.state.character?.activityQueue)||queued.state.character.activityQueue.length<1)throw new Error('Queued activity was not stored.');
  const cleared=(await send({type:'queue_clear'})).result;
  if((cleared.state.character?.activityQueue??[]).length!==0)throw new Error('Queue clear left entries behind.');
  loopChecks.push('queue_add_clear');
  await new Promise(resolve=>setTimeout(resolve,waitSeconds*1000));
  const during=await gameplay('GET');
  if(during.version!==version||during.state.activity?.targetId!==huntId)throw new Error('Reading a running hunt must not commit or drop it.');
  const claim=await send({type:'claim'});
  const before0=character(cleared.state),after=character(claim.result.state);
  if(!(after.xp>=before0.xp)||!(after.gold>=before0.gold))throw new Error('Collecting a hunt reduced XP or gold.');
  const kills=claim.result.reward?.kills??0;
  if(!Number.isSafeInteger(kills)||kills<0)throw new Error('Collected hunt reported an invalid kill count.');
  if(kills>0&&!(after.xp>before0.xp))throw new Error('Kills were credited without combat XP.');
  if(kills>Math.ceil(waitSeconds/2))throw new Error('More kills were credited than the elapsed time can allow.');
  const replayed=await gameplay('POST',claim.body);
  if(replayed.version!==claim.result.version||JSON.stringify(replayed.state.character)!==JSON.stringify(claim.result.state.character))throw new Error('Repeated collect receipt granted rewards twice.');
  loopChecks.push('hunt_settle','collect_idempotent');
  const stopped=(await send({type:'stop'})).result;
  if(stopped.state.activity)throw new Error('Stop left an activity running.');
  loopChecks.push('activity_stop');
  console.log(JSON.stringify({gameplayLoop:{huntId,waitSeconds,kills,xpGained:after.xp-before0.xp,goldGained:after.gold-before0.gold,finalVersion:version}}));
}
console.log(JSON.stringify({status:'PASS',initialVersion:before.version,committedVersion:committed.version,checks:['authenticated_read','authoritative_write','idempotent_retry','authenticated_coop_entry',...coopChecks,'android_version_headers',...(candidateSuffix?['ios_version_headers_authenticated_reads']:[]),'staging_origin_guard',...loopChecks]}));
