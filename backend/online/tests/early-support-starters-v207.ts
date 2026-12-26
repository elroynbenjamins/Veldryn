import assert from 'node:assert/strict';
import {CLASSES} from '../../../apps/mobile/src/content/classes';
import {newGame,createCharacter,effectiveStats,startCombat,combatSustainProjection,previewActivityReward,claimActivity,activeCombatHitProjection} from '../../../apps/mobile/src/core/game';
import {characterTotalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import {CONSTELLATION_POLICY_VERSION_V2} from '../../../apps/mobile/src/core/stat-tree-concept-v2';
import {assertCompactSkillsV2,projectCompactRuntimeSupportV2} from '../../../apps/mobile/src/core/compact-skill-runtime-v2';
import {compileGameplayCompactSkillsV2,compileGameplayTreeV2,readGameplayTreeV2} from '../gameplay-tree-authority-v2';
import {completeUnlockedSkillSlotsV2,validateBuildV2} from '../../src/server/combat/v2/build-contract';
import {serverBuildCatalogV2,SKILL_IDENTITIES_V2} from '../../src/server/combat/v2/skill-catalog';
import {gameplayHandler,type GameplayServices} from '../gameplay';
import type {LoadoutSkillsV2} from '../../src/server/combat/skill-selection-contract';
import type {GameState} from '../../../apps/mobile/src/core/types';
import {skillsV2PreviewFor} from '../../../apps/mobile/src/content/skills-v2-preview';
const at=1798250400000,accountId='early-review',catalog=serverBuildCatalogV2({},{});
const empty={specializationId:null,capstoneId:null,activeSkills:[],talentRanks:{},signaturePassiveIds:[]};
const pairs={DAWNKEEPER:['Sun Smite','Sunthread','Dawn Mend'],STONECALLER:['Thunder Totem','River Stone','Resonant Armor']} as const;
const slot=(classId:string,name:string)=>{const s=SKILL_IDENTITIES_V2.find(x=>x.classId===classId&&x.name===name)!;return {skillId:s.id,variantId:s.variants[0].id};};
function setup(classId:(typeof CLASSES)[number]['id'],level:number){
 const init=createCharacter(newGame(at),classId,'Early Hunter');
 const state={...init,account:{...init.account,longTermAccountScopeId:accountId},character:{...init.character!,level,xp:characterTotalXpAtLevel(level)},unlockedMonsterIds:['MOSS_RAT','FIELD_WISP','ROADSIDE_BOAR'],exploredRouteIds:['SCOUT_GREENFIELDS']};
 state.character.currentHp=effectiveStats(state).hp;return state;
}
async function main(){
 let cases=0;
 for(const cls of CLASSES){
  for(const [level,id] of [[1,'MOSS_RAT'],[2,'FIELD_WISP'],[4,'ROADSIDE_BOAR']] as const){
   const state=setup(cls.id,level),verified={classId:cls.id,level,ownedInstanceIds:new Set<string>()};
   const selection=completeUnlockedSkillSlotsV2(empty,verified,catalog);
   assert.deepEqual(selection.activeSkills,skillsV2PreviewFor(cls.id).skills.slice(0,2).map(s=>slot(cls.id,s.name)));
   const compact=compileGameplayCompactSkillsV2(cls.id,level,selection);
   const live=startCombat(state,id,at,'balanced','open',{activeFromMs:at-1,projection:{accountId,characterId:state.character.id,gameRevision:7,buildRevision:1,effects:compileGameplayTreeV2(cls.id,1,[]),effectFamilies:[],compactSkills:compact}});
   for(const stocked of [true,false]){
    const source=stocked?live:{...live,inventory:{...live.inventory,stacks:[]}};
    const reward=previewActivityReward(source,at+4*3600000);
    assert.ok(reward.kills>0);
    if(cls.id==='DAWNKEEPER'||cls.id==='STONECALLER'){
     assert.equal(reward.stoppedReason??'','');assert.equal(reward.foodConsumed,0);
     assert.equal(reward.qualifyingActivitySeconds,14400);
     const pair=pairs[cls.id];
     assert.ok(compact.direct.some(s=>s.name===pair[0]&&s.damage.length===1));
     assert.ok(compact.support?.some(s=>s.name===pair[1]));
    }
    const projection=combatSustainProjection(source,id,1,{nowMs:at});
    assert.ok(projection&&projection.killCycleSeconds>0);
    cases++;
   }
  }
 }
 for(const classId of ['DAWNKEEPER','STONECALLER'] as const){
  const [offense,retained,former]=pairs[classId],state=setup(classId,4),verified={classId,level:4,ownedInstanceIds:new Set<string>()};
  const old={...empty,activeSkills:[slot(classId,former),slot(classId,retained)]};
  assert.equal(validateBuildV2(verified,{...old,equipment:{}},catalog).valid,false);
  assert.throws(()=>compileGameplayCompactSkillsV2(classId,4,old),/skill_locked/);
  const rpc=async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   assert.equal(name,'read_gameplay_tree_server_v2');assert.equal(args.p_character_id,state.character.id);assert.equal(args.p_account_id,accountId);
   return {accountId,characterId:state.character.id,gameRevision:7,buildRevision:1,classId,characterLevel:4,policyVersion:CONSTELLATION_POLICY_VERSION_V2,slotEmpty:false,nodes:[],skills:old} as T;
  };
  const migrated=await readGameplayTreeV2(rpc,accountId,state,7,true);
  assert.deepEqual(migrated?.skills?.activeSkills,[slot(classId,offense),slot(classId,retained)]);
  assert.deepEqual((await readGameplayTreeV2(rpc,accountId,state,7,true))?.skills,migrated?.skills);
  assert.deepEqual(old.activeSkills,[slot(classId,former),slot(classId,retained)]);
  assert.equal(completeUnlockedSkillSlotsV2(migrated!.skills!,verified,catalog,true),migrated!.skills);
  const later=completeUnlockedSkillSlotsV2(old,{...verified,level:10},catalog,true);
  assert.deepEqual(later.activeSkills,[...old.activeSkills,slot(classId,offense)]);
  assert.ok(validateBuildV2({...verified,level:10},{...later,equipment:{}},catalog).valid);
 }
 // Test actual timed support healing after unlock, not an instant substitute.
 const state=setup('DAWNKEEPER',10);
 state.character.currentHp=Math.floor(effectiveStats(state).hp*.42);
 state.inventory={...state.inventory,stacks:[]};
 const selection={...empty,specializationId:'v2:spec:dawnkeeper:lightbringer',activeSkills:[slot('DAWNKEEPER','Dawn Mend')]};
 const profile=compileGameplayCompactSkillsV2('DAWNKEEPER',10,selection);
 assert.ok(profile.dawnMendHuntTimeline);
 assert.ok(projectCompactRuntimeSupportV2({...profile,dawnMendHuntTimeline:undefined},'hunt').omitted.includes('support_cast:DK_HEAL:v2:0'));
 assert.ok(!projectCompactRuntimeSupportV2(profile,'hunt').omitted.includes('support_cast:DK_HEAL:v2:0'));
 // The full level-10 default includes both direct damage and Dawn Mend.
 // Hunt projection drops the unsupported split resource, not the timed heal;
 // story still carries Radiance and its original marker. An older frozen
 // profile without the explicit marker must never gain the delayed heal.
 const mixed=compileGameplayCompactSkillsV2('DAWNKEEPER',10,{...selection,activeSkills:[slot('DAWNKEEPER','Sun Smite'),slot('DAWNKEEPER','Sunthread'),slot('DAWNKEEPER','Dawn Mend')]});
 assert.equal(mixed.resource,'radiance');assert.equal(mixed.supportStoryTimeline,true);
 const hunt=projectCompactRuntimeSupportV2(mixed,'hunt'),story=projectCompactRuntimeSupportV2(mixed,'story');
 assert.ok(hunt.omitted.includes('resource:radiance'));
 assert.ok(hunt.omitted.includes('support_story_timeline'));
 assert.ok(hunt.omitted.includes('resource_spend:DK_HEAL:v2:0'));
 assert.ok(!hunt.omitted.includes('support_cast:DK_HEAL:v2:0'));
 assert.equal(hunt.profile.resource,undefined);assert.equal(hunt.profile.supportStoryTimeline,undefined);
 assert.equal(hunt.profile.dawnMendHuntTimeline,true);
 assert.equal(story.profile.resource,'radiance');assert.equal(story.profile.supportStoryTimeline,true);
 assert.equal(story.profile.dawnMendHuntTimeline,true);
 assert.deepEqual(projectCompactRuntimeSupportV2(JSON.parse(JSON.stringify(hunt.profile)),'hunt').omitted,[]);
 assert.equal(mixed.resource,'radiance','source profile must not be mutated');
 assert.throws(()=>assertCompactSkillsV2({...mixed,supportStoryTimeline:undefined},mixed.classId),/invalid_compact_dawn_mend_hunt_timeline/);
 assert.throws(()=>assertCompactSkillsV2({...hunt.profile,timedSupport:undefined,support:[]},mixed.classId),/invalid_compact_dawn_mend_hunt_timeline/);
 assert.throws(()=>assertCompactSkillsV2({...hunt.profile,support:hunt.profile.support?.filter(s=>s.id!=='DK_HEAL:v2:0')},mixed.classId),/invalid_compact_dawn_mend_hunt_timeline/);
 assert.throws(()=>assertCompactSkillsV2({...hunt.profile,support:hunt.profile.support?.map(s=>s.id==='DK_HEAL:v2:0'?{...s,castTimeMs:1000}:s)},mixed.classId),/invalid_compact_dawn_mend_hunt_timeline/);
 const historical=projectCompactRuntimeSupportV2({...mixed,dawnMendHuntTimeline:undefined},'hunt');
 assert.ok(historical.omitted.includes('support_cast:DK_HEAL:v2:0'));
 assert.ok(!historical.profile.support?.some(s=>s.id==='DK_HEAL:v2:0'));
 // A mixed hunt is the actual player default; verify the retained heal and
 // split-claim invariance on the new resource-free frozen snapshot.
 for(const compactSkills of [profile,mixed]){
  const live=startCombat(state,'ROADSIDE_BOAR',at,'balanced','open',{activeFromMs:at-1,projection:{accountId,characterId:state.character.id,gameRevision:7,buildRevision:1,effects:compileGameplayTreeV2('DAWNKEEPER',1,[]),effectFamilies:[],compactSkills}});
  assert.equal(live.activity?.soloHuntTreeV2?.compactSkills?.dawnMendHuntTimeline,true);
  assert.equal(live.activity?.soloHuntTreeV2?.compactSkills?.resource,compactSkills===mixed?undefined:'radiance');
  let seen=false;
  for(let ms=100;ms<=15000;ms+=100){
   const effect=activeCombatHitProjection(live,at+ms)?.lastSkillEffects?.find(e=>e.name==='Dawn Mend'&&e.kind==='heal'&&(e.amount??0)>0);
   if(effect){seen=true;break;}
  }
  assert.ok(seen,'ordinary hunt runtime actually completes Dawn Mend');
  const whole=claimActivity(live,at+15000),first=claimActivity(live,at+3500);
  const rest=claimActivity(JSON.parse(JSON.stringify(first.state)),at+15000);
  assert.equal(whole.state.character?.currentHp,rest.state.character?.currentHp);
  assert.equal(whole.reward.kills,first.reward.kills+rest.reward.kills);
  // Projection uses undefined for dropped resource fields; persistence
  // removes them. Compare exactly the JSON snapshot that players reload.
  assert.deepEqual(rest.state.activity?.soloHuntTreeV2,JSON.parse(JSON.stringify(live.activity?.soloHuntTreeV2)));
 }
 console.log('PASS',cases,'starter hunt stock/no-food cases, strict persisted support migration, new vs historical support snapshot, actual delayed healing and claim/reload');
}
/** The 2.0.6 app rejects a saved Dawn Mend cooldown and shows its recovery screen instead of the
 * game. The server must therefore not start such a hunt for an app that cannot read it. */
async function olderAppHunts(){
 const ownerId='early-review-http',characterId='22222222-2222-4222-8222-222222222222';
 const verified={classId:'DAWNKEEPER' as const,level:10,ownedInstanceIds:new Set<string>()};
 const skills:LoadoutSkillsV2=completeUnlockedSkillSlotsV2<LoadoutSkillsV2>(empty,verified,catalog);
 assert.ok(skills.activeSkills.some(s=>s.skillId===slot('DAWNKEEPER','Dawn Mend').skillId),'Dawn Mend is part of the level 10 default');
 const run=async(appVersion:string|undefined,queued:boolean)=>{
  const init=setup('DAWNKEEPER',10);
  let state:GameState={...init,account:{...init.account,longTermAccountScopeId:ownerId},character:{...init.character,id:characterId,activityQueue:[]},activity:null,inventory:{...init.inventory,stacks:[]}};
  state.character!.currentHp=Math.floor(effectiveStats(state).hp*.45);
  let version=7,clock=at;
  const services:GameplayServices={
   authenticate:async()=>ownerId,randomId:()=>characterId,randomRoll:()=>.25,soloStatTreeAuthorityFromMs:1,compactSkillTreeAuthorityFromMs:1,
   rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
    if(name==='load_online_game_server_v1')return {state:JSON.parse(JSON.stringify(state)),version,serverNow:clock,characterId,walletGold:state.character!.gold,guildMember:false,communityProgress:{}} as T;
    if(name==='read_gameplay_tree_server_v2')return {accountId:ownerId,characterId,gameRevision:version,buildRevision:1,classId:'DAWNKEEPER',characterLevel:10,policyVersion:CONSTELLATION_POLICY_VERSION_V2,slotEmpty:false,nodes:[],skills} as T;
    if(name==='commit_online_game_guild_pve_v1'){const response=JSON.parse(JSON.stringify(args.p_response)) as {state:GameState;version:number};state=response.state;version=response.version;return response as T;}
    return null as T;
   },
  };
  const handler=gameplayHandler(services);
  let n=0;
  const post=async(command:unknown)=>{
   const response=await handler(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer t',...(appVersion?{'x-app-version':appVersion}:{})},body:JSON.stringify({command,requestId:'dawn-version-'+String(++n).padStart(4,'0'),expectedVersion:version})}));
   assert.equal(response.status,200,await response.clone().text());
  };
  if(queued){
   await post({type:'queue_add',args:{kind:'combat',id:'ROADSIDE_BOAR'}});
   if(!state.activity)await post({type:'queue_start'});
  }else await post({type:'start',args:{kind:'combat',id:'ROADSIDE_BOAR'}});
  assert.equal(state.activity?.kind,'combat');
  const marker=state.activity?.soloHuntTreeV2?.compactSkills?.dawnMendHuntTimeline;
  let saved=false;
  for(let i=0;i<40;i++){
   clock+=1500;await post({type:'claim'});
   saved||=JSON.stringify([state.activity?.compactSupportCooldownsV2,state.activity?.compactTimedSupportV2]).includes('DK_HEAL');
  }
  return {marker,saved};
 };
 assert.deepEqual(await run('2.0.7',false),{marker:true,saved:true},'2.0.7 plays the timed heal');
 assert.deepEqual(await run('2.10.0',false),{marker:true,saved:true},'later versions keep it');
 for(const older of ['2.0.6','1.9.9','2.0.7-beta','',undefined])assert.deepEqual(await run(older,false),{marker:undefined,saved:false},'withheld for '+String(older));
 // The queue launches its next hunt inside an ordinary command, so it follows the same rule.
 assert.deepEqual(await run('2.0.7',true),{marker:true,saved:true},'2.0.7 queued hunt');
 assert.deepEqual(await run('2.0.6',true),{marker:undefined,saved:false},'2.0.6 queued hunt');
 console.log('PASS Dawn Mend hunts are withheld from apps that cannot read them');
}
void main().then(olderAppHunts).catch(e=>{console.error(e);process.exitCode=1;});
