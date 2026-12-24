import {strict as assert} from 'node:assert';
import type {ClassId} from '../../../apps/mobile/src/core/types';
import {MemoryQModeRunRepository,QModeService} from '../../src/server/coop/qmode';
import {DAMAGE_PAIRS,SUPPORT_CLASSES,TANK_CLASSES,representativePartyMember} from './representative-party';
import {EXPEDITIONS} from '../../src/server/expeditions/content/launch-content';
import {publishedRegularDungeon} from '../../src/server/coop/dungeon-entry-policy';
import {REGIONAL_DUNGEON_BALANCE_VERSION} from '../../src/server/coop/regional-power-balance';
import {spreadOverThreads} from './support/spread-over-threads';

/** Test real published regional runs at 105% of the tier-one entry CP floor, against
 * every role combination a party can field.
 *
 * The roster comes from ./representative-party, which equips the live Equipment 2.0
 * catalogue. This file used to equip noviceSetFor() instead. That was never a party
 * anyone could field -- novice equipment is legacy and game.ts refuses to craft it -- and
 * at a high gate it needs so much raw-stat scaling to reach the Combat Power floor that
 * every composition lands on a similar low rate. Asterfall and Sunscar cleared their
 * floor anyway, so the fixture looked sound for years; it was only when Frostmarch was
 * measured that the flattening mattered, and it reported 0-21% there against 90/88/70%
 * from the calibration harness, which equips 2.0. Neither number described a real party.
 *
 * Historical runs are covered by the saved-run/legacy Q-Mode contracts, not by this gate.
 */
const publishedDungeonIds=Object.keys(EXPEDITIONS).filter(id=>publishedRegularDungeon(EXPEDITIONS[id]));
assert.ok(publishedDungeonIds.length>0,'At least one playable regular dungeon must be published');
const cases=TANK_CLASSES.flatMap(tank=>SUPPORT_CLASSES.flatMap(support=>DAMAGE_PAIRS.flatMap(damage=>publishedDungeonIds.map(dungeon=>({tank,support,damage,dungeon})))));
function simulate({tank,support,damage,dungeon}:typeof cases[number]){
  const roster=[tank,...damage,support].map((classId,index)=>representativePartyMember({dungeonId:dungeon,classId:classId as ClassId,index,tier:1}).snapshot);
  const samples=100;let clears=0;
  const bossOutcome:Record<string,{attempts:number;clears:number;failedBeforeBoss:number}>={};
  for(let seed=0;seed<samples;seed++){
   const id=`${dungeon}-${tank}-${support}-${damage[0]}-${seed}`;
   const service=new QModeService(new MemoryQModeRunRepository(),'published-loadout-balance-v1');
   let run=service.create({requestId:id,runId:id,controllerAccountId:roster[0].accountId,controllerSnapshot:roster[0],expeditionId:dungeon,tier:1,contentVersion:'online-coop-loadout-v1',balanceVersion:REGIONAL_DUNGEON_BALANCE_VERSION,nowMs:1000,profiles:roster.slice(1).map((snapshot,index)=>({profileId:'echo-'+index,sourceAccountId:snapshot.accountId,optedIn:true,publishedAtMs:0,contentVersion:'online-coop-loadout-v1',blockedAccountIds:[],snapshot}))});
   // Endurance offers a boss after seven cleared rooms. The launch-rate
   // audit must stop at the FIRST checkpoint, not run all 42 rooms.
   for(let room=0;room<10&&run.phase==='awaiting_choice';room++){
    const current=run.graph.nodes.find(node=>node.nodeId===run.currentNodeId)!;
    const choices=current.nextNodeIds.map(id=>run.graph.nodes.find(node=>node.nodeId===id)!);
    assert.ok(choices.length>0,'Published route must offer a path to the final boss');
    const checkpoint=choices.find(node=>node.kind==='boss');
    if(checkpoint)assert.equal(current.depth,7,'The first Endurance boss exit follows seven rooms');
    run=service.choose({runId:id,controllerAccountId:roster[0].accountId,optionNodeId:(checkpoint??choices.find(node=>node.kind==='camp')??choices[0]).nodeId});
   }
   const bossId=run.graph.nodes.find(node=>node.kind==='boss')?.contentId;
   assert.ok(bossId,'Every published Q-Mode route must have a final boss');
   const bucket=bossOutcome[bossId]??{attempts:0,clears:0,failedBeforeBoss:0};
   bucket.attempts++;
   if(run.phase==='completed'){clears++;bucket.clears++;}
   else if(run.graph.nodes.find(node=>node.nodeId===run.lastResolution?.nodeId)?.kind!=='boss')bucket.failedBeforeBoss++;
   bossOutcome[bossId]=bucket;
  }
  return {dungeon,tank,support,damage,clears,samples,bossOutcome};
}
async function main(){
const results=await spreadOverThreads(__filename,cases,simulate);
for(const result of results)console.log(JSON.stringify(result));
// Audit every role combination and boss roll before reporting failures so a
// single weak composition never hides a second independent balance issue.
const underperforming=results.filter(result=>result.clears/result.samples<.85);
assert.equal(underperforming.length,0,'Published regional rosters below the 85% clear-rate floor: '+JSON.stringify(underperforming));
console.log('PASS '+results.length*100+' complete published regional Q-Mode runs; only currently playable dungeons, verified level/power gates, all class roles and current balance version');
}
void main().catch(error=>{console.error(error);process.exit(1);});
