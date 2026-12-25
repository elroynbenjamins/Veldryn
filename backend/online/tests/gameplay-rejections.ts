/** A refused command must be final when a retry cannot help, stay retryable when
 * it can, and leave exactly one log line that never carries player data. */
import assert from 'node:assert/strict';
import {gameplayHandler,type GameplayServices} from '../gameplay';
import {CONSTELLATION_POLICY_VERSION_V2} from '../../../apps/mobile/src/core/stat-tree-concept-v2';
import {createCharacter,newGame,startCombat} from '../../../apps/mobile/src/core/game';
import type {GameState} from '../../../apps/mobile/src/core/types';
// The skill compiler runs only after the saved choices were read and validated,
// so a compiler defect is the one failure this stage has. Replace it to make one.
const compiler=require('../../src/server/combat/v2/skill-build-compiler') as {compileServerSkillBuildV2:(...args:unknown[])=>unknown};
const compile=compiler.compileServerSkillBuildV2;

const accountId='rejection-owner',characterId='11111111-1111-4111-8111-111111111111',secret='Private Name';
async function run(){
 const lines:{level:string;event:unknown;detail:Record<string,unknown>}[]=[];
 const original={warn:console.warn,error:console.error};
 for(const level of ['warn','error'] as const)console[level]=(event:unknown,detail:unknown)=>{lines.push({level,event,detail:detail as Record<string,unknown>});};
 try{
  const fresh=():GameState=>{const s=createCharacter(newGame(0),'WAYFINDER',secret);return {...s,character:{...s.character!,id:characterId},account:{...s.account,longTermAccountScopeId:accountId}};};
  let state=fresh(),version=7,clock=1000,commits=0,treeRead:'ok'|'lost'='ok',request=0;
  const services:GameplayServices={authenticate:async token=>token==='token'?accountId:null,randomId:()=>characterId,randomRoll:()=>.25,soloStatTreeAuthorityFromMs:1,compactSkillTreeAuthorityFromMs:1,
   rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
    if(name==='load_online_game_server_v1')return {state:structuredClone(state),version,serverNow:clock,characterId,walletGold:state.character!.gold,guildMember:false,communityProgress:{}} as T;
    if(name==='read_gameplay_tree_server_v2'){
     if(treeRead==='lost')throw Error('connection to '+secret+' lost');
     return {accountId,characterId,gameRevision:version,buildRevision:1,classId:'WAYFINDER',policyVersion:CONSTELLATION_POLICY_VERSION_V2,slotEmpty:false,nodes:[],characterLevel:state.character!.level,skills:{specializationId:null,capstoneId:null,activeSkills:[],talentRanks:{},signaturePassiveIds:[]}} as T;
    }
    if(name==='commit_online_game_guild_pve_v1'){const response=args.p_response as {state:GameState;version:number};state=structuredClone(response.state);version=response.version;commits++;return response as T;}
    return null as T;
   }};
  const handler=gameplayHandler(services);
  const post=async(command:unknown)=>{lines.length=0;const response=await handler(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer token'},body:JSON.stringify({command,requestId:'rejection-test-'+String(++request).padStart(4,'0'),expectedVersion:version})}));return {status:response.status,body:await response.json() as {error?:string}};};
  const only=(level:string,event:string,detail:Record<string,unknown>)=>{
   assert.deepEqual(lines.map(({level,event,detail})=>({level,event,detail:{...detail}})),[{level,event,detail}],'exactly one log line');
   assert.ok(!JSON.stringify(lines).includes(secret)&&!JSON.stringify(lines).includes(accountId)&&!JSON.stringify(lines).includes(characterId),'no player data in a log line');
  };
  const logged=()=>lines[0]?.detail.reason;
  const start={type:'start',args:{kind:'combat',id:'MOSS_RAT'}};
  assert.equal((await post(start)).status,200,'the fixture build compiles and starts a hunt');assert.deepEqual(lines,[]);
  state=fresh();commits=0;

  // A compiler defect is deterministic. As a 503 the client would keep the start
  // in its journal and replay it before every later action of the player.
  compiler.compileServerSkillBuildV2=()=>{throw Error('Cannot read '+secret);};
  const broken=await post(start);
  assert.equal(broken.status,400);assert.equal(broken.body.error,'Review Stats & Skills before starting combat.');assert.equal(commits,0);
  assert.match(String(logged()),/^other:[0-9a-f]{8}$/);
  only('warn','gameplay_command_rejected',{command:'start',stage:'combat_tree_compile',reason:logged()});
  compiler.compileServerSkillBuildV2=()=>{throw Error('combat_v2_unknown_ability');};
  assert.equal((await post(start)).status,400);
  only('warn','gameplay_command_rejected',{command:'start',stage:'combat_tree_compile',reason:'combat_v2_unknown_ability'});

  // A queued hunt waits; the hunt that is running still settles and pays.
  state=startCombat(fresh(),'MOSS_RAT',clock);
  state={...state,character:{...state.character!,activityQueue:[{id:'next',kind:'combat',targetId:'MOSS_RAT',tacticId:'balanced',goal:{kind:'open'}} as never]}};
  clock+=120_000;
  const settled=await post({type:'claim'});
  assert.equal(settled.status,200,'a build that does not compile never blocks a claim');assert.equal(commits,1);
  only('warn','gameplay_combat_build_deferred',{command:'claim',reason:'combat_v2_unknown_ability'});
  compiler.compileServerSkillBuildV2=compile;

  // Reading the saved choices can fail for a moment. That stays retryable.
  state=fresh();treeRead='lost';
  const lost=await post(start);
  assert.equal(lost.status,503);assert.ok(!JSON.stringify(lost.body).includes(secret));
  only('error','gameplay_retryable_failure',{command:'start',stage:'combat_tree_read',reason:'unexpected'});
  treeRead='ok';

  // Ordinary refusals: a fixed code is readable, free text is only a hash.
  const text=await post({type:'equip',args:{id:'NO_SUCH_ITEM'}});
  assert.equal(text.status,400);assert.match(String(logged()),/^other:[0-9a-f]{8}$/);
  only('warn','gameplay_command_rejected',{command:'equip',stage:'command_simulation',reason:logged()});
  const code=await post({type:'goals_set',args:{goals:[]}});
  assert.equal(code.status,400);only('warn','gameplay_command_rejected',{command:'goals_set',stage:'command_simulation',reason:code.body.error});
  const unknown=await post({type:secret});
  assert.equal(unknown.status,400);only('warn','gameplay_command_rejected',{command:'invalid',stage:'request_validation',reason:'invalid_command'});
 }finally{compiler.compileServerSkillBuildV2=compile;Object.assign(console,original);}
 console.log('PASS refused commands are final, sanitised and logged once');
}
void run().catch(error=>{console.error(error);process.exitCode=1;});
