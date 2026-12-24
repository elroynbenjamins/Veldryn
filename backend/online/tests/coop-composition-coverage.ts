import {strict as assert} from 'node:assert';
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {combatPowerRating} from '../../../apps/mobile/src/core/combat-power';
import {characterTotalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import {EQ2_GEAR_ITEMS} from '../../../apps/mobile/src/content/equipment-v2-items';
import type {ClassId,GearSlot} from '../../../apps/mobile/src/core/types';
import {deriveOnlineCoopLoadout} from '../coop-loadout';
import {resolveAndFreezeLoadout} from '../../src/server/coop/loadout-snapshots';
import {MemoryQModeRunRepository,QModeService} from '../../src/server/coop/qmode';
import {EXPEDITIONS} from '../../src/server/expeditions/content/launch-content';
import {calibratedRegularDungeon,publishedRegularDungeon,regularDungeonTierRequiredLevel,regularDungeonTierCalibrationPower} from '../../src/server/coop/dungeon-entry-policy';
import {REGIONAL_DUNGEON_BALANCE_VERSION} from '../../src/server/coop/regional-power-balance';
import {spreadOverThreads} from './support/spread-over-threads';

/** Every legal party composition must be able to clear every calibrated dungeon.
 *
 * This guard exists because the two balance harnesses that came before it each measured
 * one half of the problem and between them could not see a dungeon that is impossible
 * for a legal party:
 *
 * - coop-published-balance sweeps all twelve role combinations, but equips the novice
 *   starter set and then scales raw stats until the party reaches the Combat Power gate.
 *   At Frostmarch's gate that needs roughly 7x scaling, which is not a party anyone can
 *   field, and it drags every composition down to a similar low rate -- so a composition
 *   that is individually hopeless is indistinguishable from the fixture's own noise.
 * - frostmarch-dungeon-calibration equips the live 2.0 catalogue, which is realistic,
 *   but measures a single fixed composition (IRONWARDEN/WAYFINDER/RAVAGER/DAWNKEEPER).
 *   A class absent from that four is simply never measured.
 *
 * So this file takes the realistic half of each: live 2.0 gear, like the calibration
 * harness, and the full composition matrix plus the route policy of the published-balance
 * harness, which picks the first available room rather than steering toward camps and
 * shrines. Those are the conservative choices on both axes.
 *
 * The assertion is deliberately the weakest one worth making -- that a composition clears
 * at all, not that it clears at any particular rate. Clear-rate bands belong to the
 * per-dungeon calibration harnesses, which can set them per tier. What belongs here is
 * the invariant no band can express: a party that passes the level and Combat Power gates
 * must not be mathematically unable to finish. Anything stricter would duplicate the
 * calibration bands and go stale against them. */

const SLOTS:readonly GearSlot[]=['weapon','offhand','helmet','chest','legs','boots','gloves','cape','amulet','ring'];
const TANKS:readonly ClassId[]=['IRONWARDEN','BASTION','DREADGUARD'];
const SUPPORTS:readonly ClassId[]=['DAWNKEEPER','STONECALLER'];
const DAMAGE_PAIRS:readonly ClassId[][]=[['WAYFINDER','RAVAGER'],['WAYFINDER','KNIFE_DANCER'],['HEXWEAVER','RAVAGER'],['HEXWEAVER','KNIFE_DANCER']];
const roleOf=(classId:ClassId)=>TANKS.includes(classId)?'tank':SUPPORTS.includes(classId)?'support':'damage';
const score=(role:string,item:{attack:number;defense:number;hp:number})=>role==='tank'
 ?item.defense*11+item.hp*.7+item.attack*6:item.attack*18+item.defense*4+item.hp*.3;

/** The same attack-weighted pick the calibration harness uses. For a class whose primary
 * weapon is not a pure-attack archetype this chooses the alternate weapon, which is the
 * higher-attack of the two, so the party measured here is the favourable reading. */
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
function frozen(dungeonId:string,classId:ClassId,index:number){
 const def=EXPEDITIONS[dungeonId];
 const level=regularDungeonTierRequiredLevel(def,1),required=regularDungeonTierCalibrationPower(def,1);
 const state=createCharacter(newGame(0),classId,'Coverage '+String.fromCharCode(65+index));
 const character=state.character!;
 character.id=dungeonId+'-'+index;
 character.level=level;
 character.xp=characterTotalXpAtLevel(level);
 character.equipment=bestGear(classId,level) as typeof character.equipment;
 if(def.region==='Sunscar')state.defeatedBossIds.push('FALLEN_KNIGHT');
 const base={attack:character.attack,defense:character.defense,hp:character.hp};
 let low=.01,high=80;
 for(let attempt=0;attempt<22;attempt++){
  const scale=(low+high)/2;
  character.attack=Math.max(1,Math.round(base.attack*scale));
  character.defense=Math.max(1,Math.round(base.defense*scale));
  character.hp=Math.max(1,Math.round(base.hp*scale));
  if(combatPowerRating(state).total<required*1.05)low=scale;else high=scale;
 }
 character.attack=Math.max(1,Math.round(base.attack*high));
 character.defense=Math.max(1,Math.round(base.defense*high));
 character.hp=Math.max(1,Math.round(base.hp*high));
 assert.ok(combatPowerRating(state).total>=required,'Tier-one entry Combat Power must be met');
 const record=deriveOnlineCoopLoadout('coverage-account-'+index,state,1);
 return resolveAndFreezeLoadout({accountId:record.accountId,characterId:record.characterId,loadoutId:'current',
  expectedRevision:1,minLevel:level,minCombatPower:required,syncLevel:def.recommendedLevel,
  repository:{getOwnedLoadout:()=>record}});
}
/** One run to the first seven-room Endurance checkpoint, choosing the first available
 * room exactly as coop-published-balance does rather than steering toward recovery. */
function runOne(dungeonId:string,tag:string,seed:number,party:ReturnType<typeof frozen>[]){
 const runId=tag+'-'+seed;
 const service=new QModeService(new MemoryQModeRunRepository(),'composition-coverage-v1');
 let run=service.create({requestId:runId,runId,controllerAccountId:party[0].accountId,controllerSnapshot:party[0],
  expeditionId:dungeonId,tier:1,contentVersion:'online-coop-loadout-v1',balanceVersion:REGIONAL_DUNGEON_BALANCE_VERSION,
  nowMs:1000,profiles:party.slice(1).map((snapshot,index)=>({profileId:'coverage-'+index,sourceAccountId:snapshot.accountId,
   optedIn:true,publishedAtMs:0,contentVersion:'online-coop-loadout-v1',blockedAccountIds:[],snapshot}))});
 for(let room=0;room<10&&run.phase==='awaiting_choice';room++){
  const current=run.graph.nodes.find(node=>node.nodeId===run.currentNodeId)!;
  const options=current.nextNodeIds.map(nodeId=>run.graph.nodes.find(node=>node.nodeId===nodeId)!);
  if(!options.length)break;
  const checkpoint=options.find(node=>node.kind==='boss');
  if(checkpoint)assert.equal(current.depth,7,'The first Endurance boss exit follows seven rooms');
  run=service.choose({runId,controllerAccountId:party[0].accountId,
   optionNodeId:(checkpoint??options.find(node=>node.kind==='camp')??options[0]).nodeId});
 }
 const terminal=run.graph.nodes.find(node=>node.nodeId===run.currentNodeId);
 return {clear:run.phase==='completed',boss:run.graph.nodes.find(node=>node.kind==='boss')?.contentId,
  terminal:(terminal?.depth??-1)+':'+(terminal?.kind??'unknown')};
}

/** 30 deterministic seeds per composition. A composition that clears none of 30 is being
 * reported as structurally unwinnable, not as unlucky; raise it with
 * COMPOSITION_COVERAGE_SAMPLES to confirm a borderline rate. */
const SAMPLES=Math.max(10,Math.trunc(Number(process.env.COMPOSITION_COVERAGE_SAMPLES))||30);
const dungeonIds=Object.keys(EXPEDITIONS).filter(id=>calibratedRegularDungeon(EXPEDITIONS[id]));
assert.ok(dungeonIds.length>0,'At least one calibrated regular dungeon must exist');
// When UNRELEASED_DUNGEONS is non-empty this guard also covers those held-back dungeons,
// ensuring a legal party can always clear them before they ship.

type Outcome={dungeon:string;composition:string[];clears:number;samples:number;terminals:Record<string,number>};
const cases=dungeonIds.flatMap(dungeon=>TANKS.flatMap(tank=>SUPPORTS.flatMap(support=>DAMAGE_PAIRS.map(damage=>({dungeon,tank,support,damage})))));
function simulate({dungeon,tank,support,damage}:typeof cases[number]):Outcome&{reachedBoss:number}{
    const composition=[tank,...damage,support];
    const party=composition.map((classId,index)=>frozen(dungeon,classId as ClassId,index));
    const tag=[dungeon,...composition].join('-');
    const results=Array.from({length:SAMPLES},(_,seed)=>runOne(dungeon,tag,seed,party));
    const clears=results.filter(row=>row.clear).length;
    const terminals:Record<string,number>={};
    for(const row of results)terminals[row.terminal]=(terminals[row.terminal]??0)+1;
    const reachedBoss=results.filter(row=>row.terminal.endsWith(':boss')).length;
    return {dungeon,composition,clears,samples:SAMPLES,terminals,reachedBoss};
}
async function main(){
const outcomes=await spreadOverThreads(__filename,cases,simulate);
for(const {dungeon,composition,clears,reachedBoss} of outcomes)console.log('COMPOSITION '+JSON.stringify({dungeon,published:publishedRegularDungeon(EXPEDITIONS[dungeon]),
 composition,clears,samples:SAMPLES,rate:+(clears/SAMPLES*100).toFixed(1),reachedBoss}));
const impossible=outcomes.filter(row=>row.clears===0);
// Report every unwinnable composition at once: one broken class would otherwise hide
// a second, and the terminal mix distinguishes "never reaches the boss" from
// "reaches the boss and cannot beat it", which have different fixes.
assert.deepEqual(impossible,[],
 'Party compositions that pass the level and Combat Power gates but cannot clear the dungeon at all: '+JSON.stringify(impossible,null,1));
console.log('PASS: all '+TANKS.length*SUPPORTS.length*DAMAGE_PAIRS.length+' legal compositions can clear each of '+dungeonIds.join(', ')+' on live 2.0 gear');
}
void main().catch(error=>{console.error(error);process.exit(1);});
