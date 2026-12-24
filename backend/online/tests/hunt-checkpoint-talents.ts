/** A saved hunt may never lock a player out: the talent and worn gem rows.
 * The compiled talents live only on the server, so this is the server half of
 * apps/mobile/tests/hunt-checkpoint-lockout.ts. */
import assert from 'node:assert/strict';
import {activeCombatHitProjection,claimActivity,createCharacter,effectiveStats,newGame,offlineCapSeconds,previewActivityReward,soloHuntEffectiveStats,startCombat} from '../../../apps/mobile/src/core/game';
import {executeGameCommand} from '../../../apps/mobile/src/core/game-commands';
import {awardClassSkillXp,combinedClassCombatSkillProgress} from '../../../apps/mobile/src/core/class-skills';
import {projectWornNativeStatGemsV2} from '../../../apps/mobile/src/core/native-gem-stat-preview-v2';
import {V33_EQUIPMENT_RECIPES} from '../../../apps/mobile/src/content/equipment-recipes-v33';
import {itemDef} from '../../../apps/mobile/src/content/items';
import {statTreeV2,statTreeRouteV2,CONSTELLATION_POLICY_VERSION_V2} from '../../src/server/combat/v2/stat-tree-constellation.generated';
import {MAJOR_TALENT_DRAFTS,majorTalentNodeId} from '../../src/server/combat/v2/stat-tree-major-talent-draft';
import {completeUnlockedSkillSlotsV2} from '../../src/server/combat/v2/build-contract';
import {serverBuildCatalogV2} from '../../src/server/combat/v2/skill-catalog';
import {compileGameplayCompactSkillsV2,compileGameplayTreeV2} from '../gameplay-tree-authority-v2';
import {soloHuntTalentRuntimeFactoryV2} from '../solo-hunt-talent-authority-v2';
import type {ActiveActivity,ClassId,CraftedGearInstance,GameState} from '../../../apps/mobile/src/core/types';


const OWNER='owner',T0=1000,json=<T>(value:T):T=>JSON.parse(JSON.stringify(value)) as T;
const live={soloTalentAuthority:true,soloStatTreeAuthorityFromMs:1,compactSkillTreeAuthorityFromMs:1};
const factory=soloHuntTalentRuntimeFactoryV2(live,OWNER,T0)!;
const claim=(state:GameState,at:number)=>claimActivity(json(state),at,undefined,undefined,undefined,factory);
function hunt(cls:ClassId,nodeId:string):GameState{
 let state=createCharacter(newGame(0),cls,'Talent save');
 state={...state,account:{...state.account,longTermAccountScopeId:OWNER},character:awardClassSkillXp(state.character!,1_000_000).character};
 const c=state.character!,level=combinedClassCombatSkillProgress(c).level;
 const empty={specializationId:null,capstoneId:null,activeSkills:[],talentRanks:{},signaturePassiveIds:[]};
 const skills=completeUnlockedSkillSlotsV2(empty as never,{classId:cls,level:Math.min(c.level,60),ownedInstanceIds:new Set()},serverBuildCatalogV2({},{}),true);
 const nodes=statTreeRouteV2(statTreeV2(cls),new Set<string>(),nodeId);
 return startCombat(state,'MOSS_RAT',T0,'balanced','open',{activeFromMs:1,projection:{accountId:OWNER,characterId:c.id,gameRevision:7,buildRevision:1,effects:compileGameplayTreeV2(cls,level,nodes),effectFamilies:[],
  talentAllocation:{classId:cls,level,policyVersion:CONSTELLATION_POLICY_VERSION_V2,selectedNodeIds:[...nodes].sort()},compactSkills:compileGameplayCompactSkillsV2(cls,c.level,skills)}});
}
const character=(state:GameState,patch:object):GameState=>({...state,character:{...state.character!,...patch}});
const activity=(state:GameState,patch:Partial<ActiveActivity>):GameState=>json({...state,activity:{...state.activity!,...patch}});
const CHANGES:Record<string,(state:GameState)=>GameState>={
 'same stats':s=>s,
 'level up':s=>character(s,{level:s.character!.level+6}),
 'gear removed':s=>character(s,{equipment:{}}),
 'checkpoint from another clock':s=>activity(s,{soloTalentCheckpointV2:{...s.activity!.soloTalentCheckpointV2!,claimAtMs:s.activity!.lastClaimAtMs+90*86400000}}),
 'checkpoint with an unknown talent':s=>activity(s,{soloTalentCheckpointV2:{...s.activity!.soloTalentCheckpointV2!,nodes:[{nodeId:'RETIRED:0:x',remainingMs:1,used:true}]}}),
 'checkpoint with broken cooldowns':s=>activity(s,{soloTalentCheckpointV2:{...s.activity!.soloTalentCheckpointV2!,nodes:s.activity!.soloTalentCheckpointV2!.nodes.map(row=>({...row,remainingMs:null as never,used:-4 as never}))}}),
 'checkpoint not a table':s=>activity(s,{soloTalentCheckpointV2:'x' as never}),
 'allocation the catalogue does not know':s=>activity(s,{soloHuntTreeV2:{...s.activity!.soloHuntTreeV2!,talentAllocation:{...s.activity!.soloHuntTreeV2!.talentAllocation!,selectedNodeIds:['RETIRED:0:x']}}}),
};
const failures:string[]=[];let settlements=0;
function survives(label:string,state:GameState,at:number,gear=true){
 try{
  const clean=activity(state,{soloTalentCheckpointV2:undefined}),reference=claim(clean,at).reward,settled=claim(state,at),preview=previewActivityReward(json(state),at);
  assert.ok(settled.reward.kills<=reference.kills&&settled.reward.xp<=reference.xp&&settled.reward.gold<=reference.gold,'nothing extra');
  assert.ok(preview.kills>=0);activeCombatHitProjection(json(state),at);
  assert.ok(settled.state.character!.currentHp<=soloHuntEffectiveStats(settled.state).hp);
  claim(settled.state,at+15_000);
  for(const command of [{type:'claim'},{type:'stop'},{type:'food_queue',args:{ids:[]}},...(gear?[{type:'unequip',args:{slot:'weapon'}}]:[])]){
   const result=executeGameCommand(json(state),command,at,{accountId:OWNER,soloTalents:factory});
   if(command.type==='stop')assert.equal(result.state.activity,null);
  }
  settlements++;
 }catch(error){failures.push(label+' -> '+(error as Error).message.split('\n')[0]);}
}
// One talent of each class, and every talent of the class whose hunts resolve the most kinds of hits.
const seen=new Set<string>();
for(const row of MAJOR_TALENT_DRAFTS){
 const cls=row.classId as ClassId,all=cls==='DREADGUARD';if(!all&&seen.has(cls))continue;seen.add(cls);
 const start=hunt(cls,majorTalentNodeId(row));
 let saved:GameState|undefined,at=0;
 for(let ms=6100;ms<60_000&&!saved;ms+=700){const next=claim(start,T0+ms).state;if((next.activity?.progressFraction??0)>.2&&next.activity?.soloTalentCheckpointV2?.nodes.length)saved=json(next),at=T0+ms;}
 assert.ok(saved,'a natural save carries the talents of '+majorTalentNodeId(row));
 assert.deepEqual(claim(saved!,at+20_000),claim(saved!,at+20_000));
 for(const [name,apply] of Object.entries(CHANGES)){
  if(all&&name.startsWith('checkpoint')&&row.local!=='x2')continue;
  survives(`${majorTalentNodeId(row)}, ${name}, 20 s later`,apply(saved!),at+20_000);
  if(!['same stats','level up','gear removed'].includes(name)||row.local!=='x2'&&all)continue;
  const back=claim(saved!,at+offlineCapSeconds(saved!)*1000+3*3600_000).state;
  if(back.activity)survives(`${majorTalentNodeId(row)}, ${name}, resumed after the cap`,apply(json(back)),back.activity.lastClaimAtMs+15_000);
 }
}
assert.deepEqual(failures.slice(0,30),[],`${failures.length} talented hunts lock the player out`);

// A worn gem whose exact copy cannot be proven gives nothing, but the hunt goes on.
const ringId=V33_EQUIPMENT_RECIPES.find(row=>row.classId==='DREADGUARD'&&row.v33EquipmentTier==='T1'&&itemDef(row.output.itemId).slot==='ring')!.output.itemId;
const plain=hunt('DREADGUARD','DREADGUARD:2:b0n');
const copy:CraftedGearInstance={id:'gear:lockout:ring',itemId:ringId,ownerCharacterId:plain.character!.id,rarity:'rare',quality:80,acquireSource:'craft',sourceReceiptKey:'lockout',createdAtMs:1,
 enhancement:{rank:0,failures:0,gemIds:[],statGemId:'gem:stat2_fortitude:g5',statGemRollPercent:120,effectGemId:'gem:effect2_mercy:g5',effectGemRollPercent:100}};
const worn=json({...plain,account:{...plain.account,craftedGearInstances:[copy]},character:{...plain.character!,equipment:{...plain.character!.equipment,ring:ringId},equipmentInstanceIds:{ring:copy.id}}}) as GameState;
const unsocketed=json(worn);unsocketed.account.craftedGearInstances![0]!.enhancement={rank:0,failures:0,gemIds:[]};
const conflicts:Record<string,GameState>={};
conflicts['same copy also in the bank']=json(worn);conflicts['same copy also in the bank']!.bank.stacks.push({itemId:ringId,quantity:1,instanceId:copy.id});
conflicts['roll outside its range']=json(worn);conflicts['roll outside its range']!.account.craftedGearInstances![0]!.enhancement.statGemRollPercent=999;
conflicts['copy without a marker']=json(worn);conflicts['copy without a marker']!.character!.equipmentInstanceIds={};conflicts['copy without a marker']!.character!.gearEnhancements={[ringId]:copy.enhancement};
for(const [name,state] of Object.entries(conflicts)){
 assert.throws(()=>projectWornNativeStatGemsV2(state),/native_stat|Exact|invalid/i,name+': the strict projection still refuses the gem');
 assert.ok(effectiveStats(state).hp<=effectiveStats(worn).hp,name+': an unproven gem adds nothing');
 assert.equal(effectiveStats(state).defense<=effectiveStats(worn).defense,true);
 survives(name,claimActivity(json(state),T0+9000).state,T0+30_000,false);
 // Gear with an unproven owner stays where it is: it cannot be moved or sold.
 for(const command of [{type:'unequip',args:{slot:'weapon'}},{type:'sell',args:{id:ringId,quantity:1}}])
  if(name!=='roll outside its range')assert.throws(()=>executeGameCommand(json(state),command,T0+30_000,{accountId:OWNER}),Error,name+': '+command.type);
}
assert.deepEqual(failures,[]);assert.ok(effectiveStats(conflicts['same copy also in the bank']!).hp===effectiveStats(unsocketed).hp);
// A level-up during the hunt sends the same build with a higher level. It can never be confirmed at that revision, and
// app 2.0.6 stops at its recovery screen while such a row is saved: none may be created, and one from before is removed.
const leveled=hunt('DREADGUARD','DREADGUARD:2:b0n'),tree=leveled.activity!.soloHuntTreeV2!,allocation=tree.talentAllocation!;
assert.ok(allocation.level<60);
const read=(buildRevision:number,talentAllocation:typeof allocation)=>({activeFromMs:1,liveStatRefresh:true as const,projection:{accountId:OWNER,characterId:leveled.character!.id,gameRevision:8,buildRevision,effects:tree.effects,effectFamilies:[],talentAllocation}});
const higher={...allocation,level:allocation.level+1};
const observed=claimActivity(json(leveled),T0+1,undefined,undefined,read(1,higher),factory).state;
assert.equal(observed.activity!.pendingSoloHuntTreeV2,undefined,'a level-up queues no tree');
assert.deepEqual(observed.activity!.soloHuntTreeV2!.talentAllocation,allocation,'the hunt keeps the allocation it was frozen with');
const stuck=json(leveled);stuck.activity!.pendingSoloHuntTreeV2={accountId:OWNER,characterId:leveled.character!.id,buildRevision:1,effects:tree.effects,effectFamilies:[],talentAllocation:higher};
assert.equal(claimActivity(json(stuck),T0+1,undefined,undefined,read(1,higher),factory).state.activity!.pendingSoloHuntTreeV2,undefined,'the next server read removes a row from before');
const fought=claimActivity(json(stuck),T0+120_000,undefined,undefined,undefined,factory);
assert.ok(fought.reward.kills>0);assert.equal(fought.state.activity!.pendingSoloHuntTreeV2,undefined,'so does the next enemy');
const usual=claimActivity(json(leveled),T0+120_000,undefined,undefined,undefined,factory);
for(const key of ['kills','xp','gold'] as const)assert.ok(fought.reward[key]<=usual.reward[key],'and it never pays more');
// While the row was saved the hunt fought without its talents. From here on it has them back.
assert.equal(fought.reward.nextSoloTalentCheckpointV2,undefined);
assert.ok(claimActivity(json(fought.state),T0+150_000,undefined,undefined,undefined,factory).reward.nextSoloTalentCheckpointV2,'the talents fight again');
// A real change of the build still arrives at the next enemy.
const fewer={...higher,selectedNodeIds:allocation.selectedNodeIds.slice(0,1)};
assert.equal(claimActivity(claimActivity(json(leveled),T0+1,undefined,undefined,read(2,fewer),factory).state,T0+120_000,undefined,undefined,undefined,factory).state.activity!.soloHuntTreeV2!.buildRevision,2);
console.log(`PASS talented and gemmed hunts never lock a player out: ${settlements} settlements`);
