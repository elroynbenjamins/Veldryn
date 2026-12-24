// Run the actual generated Edge entrypoint with a fake Deno host and
// authenticated RPC transport. No network, secrets, or player data.
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url);
const {newGame,createCharacter}=require('../../backend/dist/online/apps/mobile/src/core/game.js');
const {characterTotalXpAtLevel}=require('../../backend/dist/online/apps/mobile/src/core/progression.js');
const {awardClassSkillXp,combinedClassCombatSkillProgress}=require('../../backend/dist/online/apps/mobile/src/core/class-skills.js');
const {statTreeV2}=require('../../backend/dist/online/apps/mobile/src/core/stat-tree-concept-v2.js');
// The committed bundle is the compact one; 'legacy' is only for a bundle built with --legacy-skills.
const mode=process.argv[2]??'compact';
assert.ok(['legacy','compact'].includes(mode));
const bytes=readFileSync(new URL('../../backend/supabase/functions/gameplay/index.ts',import.meta.url));
const dir=mkdtempSync(join(tmpdir(),'veldryn-actual-edge-http-'));
const origFetch=globalThis.fetch,origDeno=globalThis.Deno,origWarn=console.warn;
const accountId='fixture-account',characterId='11111111-1111-4111-8111-111111111111';
const versionPolicy=[{platform:'android',minimum_version:'2.0.0',latest_version:'2.0.2',maintenance_mode:false}];
const selections={
 KNIFE_DANCER:{spec:'bladedancer',choices:[['scarlet_loop','flurry'],['feintstep','lunge'],['blade_flurry','rapid']],talentRanks:{'v2:passive:knife_dancer:quick_steel':3}},
 WAYFINDER:{spec:'deadeye',choices:[['windshot','gale'],['perfect_quarry','sniper'],['hunter_mark','weak_point']],talentRanks:{}},
};
async function runCase(classId,requested,expected){
 let state=createCharacter(newGame(0),classId,'Edge Fixture');
 const fixture=selections[classId],key=classId.toLowerCase();
 state={...state,account:{...state.account,longTermAccountScopeId:accountId},character:{...awardClassSkillXp(state.character,5913540).character,id:characterId,level:36,xp:characterTotalXpAtLevel(36),activityQueue:[]},activity:null};
 if(classId==='KNIFE_DANCER'){
  state.character.xp=3810941;
  state.character.classSkills=[{skillId:'blade_rhythm',xp:2956770,level:36},{skillId:'precision',xp:2956770,level:36}];
 }
 let nodes;
 if(classId==='KNIFE_DANCER'){
  nodes=[];
  for(let branch=0;branch<4;branch++)for(const suffix of ['a','b','c','f','m','n'])if(branch!==3||suffix!=='m')nodes.push(classId+':1:b'+branch+suffix);
  nodes.push(classId+':1:k',...Array.from({length:6},(_,i)=>classId+':1:t'+(i+1)));
  assert.equal(combinedClassCombatSkillProgress(state.character).level,31);
 }else nodes=[statTreeV2(classId).nodes.find(n=>n.root).id];
 const skills={specializationId:'v2:spec:'+key+':'+fixture.spec,capstoneId:null,activeSkills:fixture.choices.map(([skill,variant])=>({skillId:'v2:skill:'+key+':'+skill,variantId:'v2:skill:'+key+':'+skill+':'+variant})),talentRanks:fixture.talentRanks,signaturePassiveIds:[]};
 let version=2243,clock=1000,handler,commits=0,treeReads=0;
 const receipts=new Map(),warnings=[];
 const rpc=(name,args)=>{
  if(name==='record_online_command_outcome_server_v1'||name==='guild_quest_record_contributions_v1')return null;
  assert.equal(args.p_account_id,accountId,name+' scope');
  if(name==='record_player_activity_server_v1')return null;
  if(name==='load_online_game_server_v1')return {state,version,serverNow:clock,characterId,walletGold:state.character.gold,guildMember:false,communityProgress:{}};
  if(name==='read_online_game_receipt_server_v1')return receipts.get(args.p_request_id)??null;
  if(name==='read_gameplay_tree_server_v2'){
   treeReads++;
   assert.equal(args.p_character_id,characterId);assert.equal(args.p_expected_version,version);
   return {accountId,characterId,gameRevision:version,buildRevision:15,classId,characterLevel:36,policyVersion:'stat-constellation-v2-20261209',slotEmpty:false,nodes,skills};
  }
  if(name==='commit_online_game_guild_pve_v1'){
   assert.equal(args.p_expected_version,version);
   const response=args.p_response;
   assert.equal(response.version,version+1);
   state=structuredClone(response.state);version=response.version;commits++;
   receipts.set(args.p_request_id,{requestHash:args.p_request_hash,response});
   return response;
  }
  throw Error('unexpected RPC '+name);
 };
 const env={SUPABASE_URL:'https://mock.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake-service',SUPABASE_ANON_KEY:'fake-anon',SOLO_STAT_TREE_AUTHORITY:'true',REGIONAL_STAT_TREE_AUTHORITY:'true',SOLO_STAT_TREE_ACTIVE_FROM_MS:'1',REGIONAL_STAT_TREE_ACTIVE_FROM_MS:'1',COMPACT_SKILL_TREE_AUTHORITY:requested?'true':'false',REGIONAL_SKILL_TREE_AUTHORITY:'true'};
 globalThis.Deno={env:{get:k=>env[k]},serve:h=>{handler=h;}};
 console.warn=(...args)=>{warnings.push(args.join(' '));};
 globalThis.fetch=async (input,init)=>{
  const u=new URL(String(input));
  assert.equal(u.origin,'https://mock.invalid','no external network');
  if(u.pathname==='/auth/v1/user')return Response.json({id:accountId,app_metadata:{}});
  if(u.pathname==='/rest/v1/app_release_policy')return Response.json(versionPolicy);
  if(u.pathname.startsWith('/rest/v1/rpc/'))return Response.json(rpc(u.pathname.split('/').at(-1),JSON.parse(init.body)));
  throw Error('unexpected fetch '+u.pathname);
 };
 const file=join(dir,mode+'-'+classId+'-'+requested+'.mjs');
 writeFileSync(file,bytes);
 await import(pathToFileURL(file).href);
 assert.equal(typeof handler,'function');
 assert.ok(warnings.includes('gameplay_regional_skill_authority_disabled_missing_engine'));
 assert.equal(warnings.includes('gameplay_compact_skill_authority_disabled_missing_compiler'),mode==='legacy'&&requested);
 const headers={authorization:'Bearer fixture-token','x-app-version':'2.0.2','x-app-platform':'android'};
 const call=(body)=>handler(new Request('https://mock.invalid/functions/v1/gameplay',{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined}));
 const read=await call();assert.equal(read.status,200);const snapshot=await read.json();
 assert.ok(Object.keys(snapshot.confirmedTreeV2.effects).length>0,'Stat Tree bonuses stay authoritative');
 const pending={requestId:'fixture-pending-start',expectedVersion:version,command:{type:'start',args:{kind:'combat',id:'MOSS_RAT'}}};
 const started=await call(pending),payload=await started.json();
 if(expected==='unsupported'){
  assert.equal(started.status,400,JSON.stringify(payload));
  assert.match(payload.error,/combat_v2_compact_unsupported_resource_timeline/);
  assert.equal(commits,0,'unsupported selected effects must not commit');
  console.log('PASS actual bundle: Knife Dancer unsupported resource timeline is a definitive rejection, not a 503');
  return;
 }
 assert.equal(started.status,200,JSON.stringify(payload).slice(0,600));
 assert.equal(payload.state.activity.kind,'combat');assert.equal(commits,1);
 assert.deepEqual(payload.state.activity.soloHuntTreeV2.effects,snapshot.confirmedTreeV2.effects);
 const frozen=payload.state.activity.soloHuntTreeV2.compactSkills;
 if(expected==='compiled')assert.equal(new Set(frozen.selectedIds).size,3);
 else assert.equal(frozen,undefined,'no hidden skill execution while authority is paused');
 const replay=await call(pending);assert.equal(replay.status,200);assert.deepEqual(await replay.json(),payload);assert.equal(commits,1);
 clock+=120000;
 const reads=treeReads;
 const claim={requestId:'fixture-pending-claim',expectedVersion:version,command:{type:'claim'}};
 const result=await call(claim);assert.equal(result.status,200);const receipt=await result.json();
 assert.equal(commits,2);assert.equal(treeReads,reads,'existing encounter claims use frozen state');
 const retried=await call(claim);assert.equal(retried.status,200);assert.deepEqual(await retried.json(),receipt);assert.equal(commits,2);
 console.log('PASS actual bundle: '+mode+' '+classId+' flag='+requested+' start, tree snapshot, claim and exact idempotent replay');
}
try{
 if(mode==='legacy')await runCase('KNIFE_DANCER',true,'legacy');
 else{
  await runCase('KNIFE_DANCER',false,'legacy');
  await runCase('KNIFE_DANCER',true,'compiled');
  await runCase('WAYFINDER',true,'compiled');
 }
}finally{globalThis.fetch=origFetch;globalThis.Deno=origDeno;console.warn=origWarn;rmSync(dir,{recursive:true,force:true});}
