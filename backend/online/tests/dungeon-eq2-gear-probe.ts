import {createCharacter,newGame,effectiveStats} from '../../../apps/mobile/src/core/game';
import {combatPowerRating} from '../../../apps/mobile/src/core/combat-power';
import {characterTotalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import {EQ2_GEAR_ITEMS} from '../../../apps/mobile/src/content/equipment-v2-items';
import {noviceItemId,noviceSetFor} from '../../../apps/mobile/src/content/novice-sets';
import type {ClassId,GearSlot} from '../../../apps/mobile/src/core/types';
import {deriveOnlineCoopLoadout} from '../coop-loadout';
import {resolveAndFreezeLoadout} from '../../src/server/coop/loadout-snapshots';
import {MemoryQModeRunRepository,QModeService} from '../../src/server/coop/qmode';
import {EXPEDITIONS} from '../../src/server/expeditions/content/launch-content';
import {regularDungeonTierRequiredLevel,regularDungeonTierRequiredPower} from '../../src/server/coop/dungeon-entry-policy';
import {REGIONAL_DUNGEON_BALANCE_VERSION} from '../../src/server/coop/regional-power-balance';

/** REPORT-ONLY probe (no release assertions): how do the published dungeons play
 * for a party wearing real Equipment 2.0 gear instead of a stat-scaled novice outfit?
 *
 * Gear is the neutral roll of each live 2.0 piece (Common, quality 50, +0, no gems,
 * no crafted instance), chosen per slot as the best piece the character may wear at
 * that level. Class skills stay at level 1 and no companion is equipped, so this is
 * a floor for a 2.0 character of that level, not a typical one. */
type DungeonId='EXP_001'|'EXP_003';
type Tier=1|2|3;
const classes:readonly ClassId[]=['IRONWARDEN','WAYFINDER','RAVAGER','DAWNKEEPER'];
const SLOTS:readonly GearSlot[]=['weapon','offhand','helmet','chest','legs','boots','gloves','cape','amulet','ring'];
const allClasses:readonly ClassId[]=['IRONWARDEN','BASTION','DREADGUARD','DAWNKEEPER','STONECALLER','WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER'];
const roleOf=(classId:ClassId)=>['IRONWARDEN','BASTION','DREADGUARD'].includes(classId)?'tank':['DAWNKEEPER','STONECALLER'].includes(classId)?'support':'damage';
const score=(role:string,item:{attack:number;defense:number;hp:number})=>role==='tank'
 ?item.defense*11+item.hp*.7+item.attack*6:item.attack*18+item.defense*4+item.hp*.3;

function bestGear(classId:ClassId,level:number){
 const role=roleOf(classId),equipment:Partial<Record<GearSlot,string>>={};
 for(const slot of SLOTS){
  const options=EQ2_GEAR_ITEMS.filter(item=>!item.id.startsWith('EQ2_PARTY_')&&item.slot===slot&&item.requiredLevel<=level&&(!item.classRestriction||item.classRestriction===classId));
  if(!options.length)continue;
  options.sort((a,b)=>score(role,b)-score(role,a)||a.id.localeCompare(b.id));
  equipment[slot]=options[0].id;
 }
 return equipment;
}
function character(classId:ClassId,level:number,index:number,gear:'eq2'|'novice'){
 const state=createCharacter(newGame(0),classId,'Gear Probe');
 const char=state.character!;
 char.id='probe-'+gear+'-'+level+'-'+index;char.xp=characterTotalXpAtLevel(level);char.level=level;
 char.equipment=gear==='eq2'?bestGear(classId,level) as typeof char.equipment
  :Object.fromEntries(noviceSetFor(classId).slots.map(slot=>[slot,noviceItemId(classId,slot)])) as typeof char.equipment;
 return state;
}
function party(id:DungeonId,tier:Tier,level:number,ignoreGate=false){
 const def=EXPEDITIONS[id],required=ignoreGate?0:regularDungeonTierRequiredPower(def,tier),minLevel=regularDungeonTierRequiredLevel(def,tier);
 return classes.map((classId,index)=>{
  const state=character(classId,level,index,'eq2'),cp=combatPowerRating(state).total;
  const record=deriveOnlineCoopLoadout('probe-account-'+index,state,1);
  let snapshot,error:string|undefined;
  try{snapshot=resolveAndFreezeLoadout({accountId:record.accountId,characterId:record.characterId,loadoutId:'current',expectedRevision:1,
   minLevel,minCombatPower:required,syncLevel:def.recommendedLevel,repository:{getOwnedLoadout:()=>record}});}
  catch(e){error=String((e as Error).message);}
  return {classId,cp,snapshot,error,slots:Object.keys(state.character!.equipment).length};
 });
}
function runOne(id:DungeonId,tier:Tier,seed:number,snapshots:NonNullable<ReturnType<typeof party>[number]['snapshot']>[]){
 const repository=new MemoryQModeRunRepository(),service=new QModeService(repository,'regional-balance-probe-v1');
 const runId=id+'-eq2-tier-'+tier+'-seed-'+seed;
 let run=service.create({requestId:runId,runId,controllerAccountId:snapshots[0].accountId,controllerSnapshot:snapshots[0],expeditionId:id,tier,
  contentVersion:'online-coop-loadout-v1',balanceVersion:REGIONAL_DUNGEON_BALANCE_VERSION,nowMs:1000,
  profiles:snapshots.slice(1).map((snapshot,index)=>({profileId:'eq2-probe-'+index,sourceAccountId:snapshot.accountId,optedIn:true,
   publishedAtMs:0,contentVersion:'online-coop-loadout-v1',blockedAccountIds:[],snapshot}))});
 const priority=['camp','shrine','event','treasure','merchant','echo','battle','risk','elite','boss'];
 for(let room=0;room<10&&run.phase==='awaiting_choice';room++){
  const current=run.graph.nodes.find(node=>node.nodeId===run.currentNodeId)!;
  const options=current.nextNodeIds.map(nodeId=>run.graph.nodes.find(node=>node.nodeId===nodeId)!);
  if(!options.length)break;
  const boss=options.find(node=>node.kind==='boss');
  options.sort((a,b)=>priority.indexOf(a.kind)-priority.indexOf(b.kind));
  run=service.choose({runId,controllerAccountId:snapshots[0].accountId,optionNodeId:(boss??options[0]).nodeId});
 }
 const terminal=run.graph.nodes.find(node=>node.nodeId===run.currentNodeId);
 return {clear:run.phase==='completed',depth:terminal?.depth??-1,kind:terminal?.kind??'unknown'};
}
function clearRate(id:DungeonId,tier:Tier,level:number,samples=40,ignoreGate=false){
 const roster=party(id,tier,level,ignoreGate);
 const base={id,tier,level,cp:roster.map(row=>row.cp),minCp:Math.min(...roster.map(row=>row.cp)),required:regularDungeonTierRequiredPower(EXPEDITIONS[id],tier)};
 if(roster.some(row=>!row.snapshot))return {...base,admitted:false,errors:roster.map(row=>row.classId+':'+(row.error??'ok'))};
 const snapshots=roster.map(row=>row.snapshot!);
 const results=Array.from({length:samples},(_,seed)=>runOne(id,tier,seed,snapshots));
 const fails=results.filter(row=>!row.clear);
 return {...base,admitted:true,clears:results.length-fails.length,samples,
  readiness:snapshots.map(row=>Number(row.readiness.normalizedScore.toFixed(2))),
  failedAt:Object.fromEntries([...new Set(fails.map(row=>row.depth+':'+row.kind))].map(key=>[key,fails.filter(row=>row.depth+':'+row.kind===key).length]))};
}

// 1. Character-sheet picture: novice outfit vs neutral 2.0 gear at a spread of levels.
for(const level of [10,11,12,15,20,25,26,30,35,39,40,45,50,52]){
 {const cps=allClasses.map((classId,index)=>combatPowerRating(character(classId,level,index,'eq2')).total);
  console.log('EQ2_GEAR_FLOOR '+JSON.stringify({level,min:Math.min(...cps),max:Math.max(...cps),cps}));}
 console.log('EQ2_GEAR_SHEET '+JSON.stringify({level,rows:classes.map((classId,index)=>{
  const eq2=character(classId,level,index,'eq2'),novice=character(classId,level,index,'novice'),a=effectiveStats(eq2),b=effectiveStats(novice);
  return {classId,slots:Object.keys(eq2.character!.equipment).length,cp:combatPowerRating(eq2).total,noviceCp:combatPowerRating(novice).total,
   vsNovice:{attack:Number((a.attack/b.attack).toFixed(2)),defense:Number((a.defense/b.defense).toFixed(2)),hp:Number((a.hp/b.hp).toFixed(2))}};
 })}));
}
// 2. For every published tier: the first level at which a neutral 2.0 party passes the
//    Combat Power gate, the clear rate there, and the clear rate at higher levels.
for(const id of ['EXP_001','EXP_003'] as const)for(const tier of [1,2,3] as const){
 const def=EXPEDITIONS[id],minLevel=regularDungeonTierRequiredLevel(def,tier),required=regularDungeonTierRequiredPower(def,tier);
 let gateLevel:number|undefined;
 for(let level=minLevel;level<=75;level++){if(party(id,tier,level).every(row=>row.cp>=required)){gateLevel=level;break;}}
 console.log('EQ2_GEAR_GATE '+JSON.stringify({id,tier,minLevel,required,recommendedLevel:def.recommendedLevel,firstLevelNeutralGearPassesGate:gateLevel??'never<=75',
  cpAtMinLevel:party(id,tier,minLevel).map(row=>row.cp)}));
 const levels=[...new Set([gateLevel,gateLevel===undefined?undefined:gateLevel+5,def.recommendedLevel,def.recommendedLevel+10]
  .filter((value):value is number=>value!==undefined&&value>=(gateLevel??minLevel)))].sort((a,b)=>a-b);
 for(const level of levels)console.log('EQ2_GEAR_CLEAR '+JSON.stringify(clearRate(id,tier,level)));
}
// 3. Difficulty by character level alone (Combat Power gate ignored): shows whether the
//    challenge comes from the encounter or only from being under the dungeon's sync level.
for(const [id,levels] of [['EXP_001',[10,12,15]],['EXP_003',[25,30,35,40,45]]] as const)for(const tier of [2,3] as const)
 for(const level of levels)console.log('EQ2_GEAR_UNGATED '+JSON.stringify(clearRate(id,tier,level,40,true)));
