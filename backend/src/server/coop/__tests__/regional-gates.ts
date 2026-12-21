/** Clear-rate gate for the regional expeditions that run on raw content.
 *
 * Production scales a region's encounters through REGIONAL_DUNGEON_BALANCE,
 * but that table only has rows for Asterfall (EXP_001) and Sunscar (EXP_003).
 * Every other co-op expedition fights its authored definitions unscaled, so
 * for those this harness is what production does, and a party at the
 * recommended level must clear them most of the time.
 *
 * The cases are derived, not listed: an expedition enters the gate as soon as
 * it is co-op implemented and has no regional row. Ashlands (EXP_007/EXP_008)
 * is not co-op implemented yet and so is not measured; when it ships it is
 * picked up here automatically rather than needing this file edited.
 */
import { strict as assert } from 'node:assert';
import { launchPlayer } from '../../combat/content/launch-combat';
import { EXPEDITIONS } from '../../expeditions/content/launch-content';
import { generateCoopRouteGraph } from '../../expeditions/route-generation';
import { initialPersistentRunState, resolveCoopNode } from '../../expeditions/node-resolution';
import { REGIONAL_DUNGEON_BALANCE, regionalPowerMultipliers } from '../regional-power-balance';
import { ASTERFALL_COOP_CORRECTED, ROOTBOUND_COOP_BALANCE_V2 } from '../config';

const GATE=75;
const scaled=new Set(Object.keys(REGIONAL_DUNGEON_BALANCE));
const cases=Object.entries(EXPEDITIONS)
 .filter(([id,expedition])=>expedition.coopImplemented&&!scaled.has(id))
 .map(([id,expedition])=>[id,expedition.recommendedLevel] as const);
assert.ok(cases.length>0,'no unscaled co-op expedition is being gated');

const results:Record<string,number>={};
for(const [expeditionId,level] of cases){
 const party=['Ironwarden','Wayfinder','Ravager','Dawnkeeper'].map(classId=>launchPlayer(classId,level));
 let clears=0;
 for(let seed=0;seed<100;seed++){
  const runId=`regional-gate-${expeditionId}-${seed}`,secret='regional-gate-v1',graph=generateCoopRouteGraph(secret,expeditionId,runId,'content-v3','regional-v2');
  let state=initialPersistentRunState(party),current=graph.entryNodeId,success=true;
  for(let depth=1;depth<=graph.preBossNodeCount;depth++){const currentNode=graph.nodes.find(node=>node.nodeId===current)!;const choices=currentNode.nextNodeIds.map(id=>graph.nodes.find(node=>node.nodeId===id)!);const selected=choices.find(node=>node.kind==='camp')??choices.find(node=>node.kind==='battle')??choices[0];const result=resolveCoopNode({runId,serverSecret:secret,node:selected,players:party,state});state=result.state;current=selected.nodeId;if(!result.success){success=false;break;}}
  if(success){const boss=graph.nodes.find(node=>node.nodeId===graph.bossNodeId)!;success=resolveCoopNode({runId,serverSecret:secret,node:boss,players:party,state}).success;}
  if(success)clears++;
 }
 results[expeditionId]=clears;
 assert.ok(clears>=GATE,`${expeditionId} clear rate ${clears}% below the ${GATE}% regional gate`);
}
// Ashlands is authored but not co-op implemented. If that changes without a
// regional row or a tuning pass, the loop above will say so on the next run.
for(const id of ['EXP_007','EXP_008'])
 assert.equal(EXPEDITIONS[id].coopImplemented,false,`${id} is co-op implemented now and must be gated or given a regional row`);
// The Bell-Warden retune must not move the scaled Asterfall runs that share
// its content. That one is exact arithmetic, so it is checked as arithmetic
// rather than re-simulated.
// The Bell-Warden now takes Asterfall's 2.9x correction in resolveCoopNode, so
// a scaled EXP_001 run must divide exactly that back out and land where it did.
assert.ok(ASTERFALL_COOP_CORRECTED('BOSS_EXP_BELL'));
for(const tier of [1,2,3] as const){
 const bell=regionalPowerMultipliers('EXP_001',tier,true,'BOSS_EXP_BELL')!;
 const effective=bell.attack*ROOTBOUND_COOP_BALANCE_V2.enemyAttackMultiplier
  /REGIONAL_DUNGEON_BALANCE.EXP_001.attack[tier-1];
 const before=tier===3?1.025:tier===2?1.03:1;
 assert.ok(Math.abs(effective/before-1)<.001,
  `EXP_001 Bell-Warden tier ${tier} effective attack moved: ${effective.toFixed(4)} vs ${before}`);
}
console.log('regional gate tests passed',JSON.stringify(results));
