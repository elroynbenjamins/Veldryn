import assert from 'node:assert/strict';
import type {ClassId} from '../../../apps/mobile/src/core/types';
import {representativePartyMember} from './representative-party';
import {MemoryQModeRunRepository,QModeService} from '../../src/server/coop/qmode';
import {EXPEDITIONS} from '../../src/server/expeditions/content/launch-content';
import {calibratedRegularDungeon,publishedRegularDungeon,regularDungeonTierRequiredLevel,regularDungeonTierRequiredPower,regularDungeonTierCalibrationPower} from '../../src/server/coop/dungeon-entry-policy';
import {REGIONAL_DUNGEON_BALANCE,REGIONAL_DUNGEON_BALANCE_VERSION,regionalPowerMultipliers} from '../../src/server/coop/regional-power-balance';
import {dungeonBossVariantsFor,nativeDungeonBossRewardPreviewV2} from '../../src/server/expeditions/content/dungeon-boss-rotation';
import {findEffectGemV2} from '../../src/server/equipment/gems/gem-catalog-v2';

/** Calibration and release guard for Frostmarch (EXP_005), the first dungeon whose
 * tiers span a single gear tier with two level steps instead of two gear tiers.
 *
 * Frostmarch encounters are authored on the 1.x level-70 ladder. The 2.0 launch band
 * is 45-60 (T5 only), so REGIONAL_DUNGEON_BALANCE.EXP_005 re-levels them to the
 * level-45 entry gate in exactly the way Sunscar is re-levelled from 45 to 25. This
 * file is the record of what that re-levelling was calibrated against: a synthetic
 * equal-Combat-Power party, not a claim about live player inventory or win rates.
 *
 * The harness asks for the authored set (calibratedRegularDungeon) rather than the
 * published one, so the balance stays measured and guarded
 * while entry stays closed.
 *
 * SCOPE -- this file measures ONE composition (the four classes below) and its clear
 * rates are not a release signal on their own. Every party containing a HEXWEAVER
 * clears 0% of EXP_005 -- co-op normalizes the primary stats, so this is the class kit,
 * not the gear -- which this harness cannot see because
 * HEXWEAVER is not in its roster. coop-composition-coverage.ts covers all twelve legal
 * role combinations and is the gate that has to be green before EXP_005 is released.
 */
const ID='EXP_005' as const;
const def=EXPEDITIONS[ID];
const classes:readonly ClassId[]=['IRONWARDEN','WAYFINDER','RAVAGER','DAWNKEEPER'];
/** Every tier's roster is built at the dungeon's entry level, exactly as the published
 * regional calibration does, so the only difference between tiers is the Combat Power
 * target and the tier's own enemy multipliers. An earlier draft of this harness varied
 * the assumed gear level per tier (T4 at 45, T5 at 52, Shiverlake T5 at 56); that made
 * the tiers incomparable, because the roster is scaled to hit its Combat Power target
 * and a higher-level base needs less scaling, which changes the party's stat shape
 * rather than only its rating. Tier II then cleared 97.5% of 200 runs while Tier III,
 * on nearly the same multipliers, cleared 78%. Gear tiers belong in the entry-gate
 * reasoning (dungeon-entry-policy.ts), not in this roster. */
const ROSTER_LEVEL=regularDungeonTierRequiredLevel(def,1);

assert.equal(calibratedRegularDungeon(def),true,'EXP_005 must carry a full requirements row before it can be calibrated');
assert.equal(publishedRegularDungeon(def),false,'This harness measures a dungeon that is authored but not yet enterable; publishing it is a separate, deliberate change');
assert.equal(def.region,'Frostmarch');
assert.equal(def.coopImplemented,true);

// ── 1. The re-levelling itself ──────────────────────────────────────
const row=REGIONAL_DUNGEON_BALANCE.EXP_005;
assert.equal(row.enemyLevel,regularDungeonTierRequiredLevel(def,1),'Enemy level must equal the dungeon entry gate, as it does for Asterfall and Sunscar');
assert.ok(row.enemyLevel<def.recommendedLevel,'Frostmarch is authored above its launch band and must be re-levelled downward');
for(const stat of ['attack','hp','defense'] as const)
 for(let tier=1;tier<3;tier++)
  assert.ok(row[stat][tier]>=row[stat][tier-1],`EXP_005 ${stat} must not fall as the tier rises`);
for(const tier of [1,2,3] as const){
 const multipliers=regionalPowerMultipliers(ID,tier,true);
 assert.ok(multipliers,'A calibrated dungeon must resolve regional multipliers');
 assert.equal(multipliers!.enemyLevel,row.enemyLevel);
}
assert.equal(regionalPowerMultipliers(ID,1,false),undefined,'Saved legacy runs must keep their original tuning');

// ── 2. Boss reward identity ─────────────────────────────────────────
const bosses=dungeonBossVariantsFor(ID);
assert.equal(bosses.length,2,'Frostmarch carries the two authored Shiverlake bosses');
const preview=nativeDungeonBossRewardPreviewV2(ID);
assert.equal(preview.length,2,'The v2 preview must resolve for Frostmarch');
for(const entry of preview){
 assert.equal(entry.releaseEnabled,false,'Frostmarch gem odds must not be advertised before release');
 const damage=entry.gemFamilies.filter(familyId=>findEffectGemV2(familyId)?.category==='damage');
 assert.equal(damage.length>0,true,`${entry.bossId} must drop at least one damage-category family, or its clears are worthless to a DPS player`);
}
assert.deepEqual(
 preview.map(entry=>entry.gemFamilies.filter(familyId=>findEffectGemV2(familyId)?.category==='damage')),
 [['effect2_ruin'],['effect2_execution']],
 'Each Frostmarch boss offers a distinct damage family',
);

// ── 3. Synthetic equal-Combat-Power roster ──────────────────────────
/** Equal-Combat-Power party at 105% of the tier's calibration power, from ./representative-party,
 * which equips the live Equipment 2.0 catalogue. Scaling to the rating keeps the party
 * comparable across tiers; it is not a model of how a real character reaches it.
 *
 * ROSTER_LEVEL is passed for every tier so the only difference between tiers is the
 * Combat Power target and the tier's own enemy multipliers, for the reason recorded above. */
function calibratedRoster(tier:1|2|3){
 return classes.map((classId,index)=>representativePartyMember({
  dungeonId:ID,classId,index,tier,level:ROSTER_LEVEL,
  accountPrefix:'frostmarch-account-',characterName:'Frostmarch Balance',
 }));
}
/** One full Q-Mode run taken to its first seven-room Endurance boss checkpoint, the
 * same short-run shape the published regional calibration uses. */
function runOne(tier:1|2|3,seed:number,roster:ReturnType<typeof calibratedRoster>){
 const repository=new MemoryQModeRunRepository();
 const service=new QModeService(repository,'frostmarch-balance-probe-v1');
 const runId=ID+'-tier-'+tier+'-seed-'+seed,characters=roster.map(row=>row.snapshot);
 let run=service.create({
  requestId:runId,runId,controllerAccountId:characters[0].accountId,
  controllerSnapshot:characters[0],expeditionId:ID,tier,
  contentVersion:'online-coop-loadout-v1',balanceVersion:REGIONAL_DUNGEON_BALANCE_VERSION,
  nowMs:1000,profiles:characters.slice(1).map((snapshot,index)=>({
   profileId:'frostmarch-probe-'+index,sourceAccountId:snapshot.accountId,optedIn:true,
   publishedAtMs:0,contentVersion:'online-coop-loadout-v1',blockedAccountIds:[],snapshot,
  })),
 });
 assert.equal(run.enduranceRouteVersion,1,'A regionally balanced Frostmarch run inherits the Endurance route');
 const priority=['camp','shrine','event','treasure','merchant','echo','battle','risk','elite','boss'];
 for(let room=0;room<10&&run.phase==='awaiting_choice';room++){
  const current=run.graph.nodes.find(node=>node.nodeId===run.currentNodeId)!;
  const options=current.nextNodeIds.map(nodeId=>run.graph.nodes.find(node=>node.nodeId===nodeId)!);
  if(!options.length)break;
  const checkpointBoss=options.find(node=>node.kind==='boss');
  if(checkpointBoss)assert.equal(current.depth,7,'The first Endurance boss exit follows seven normal rooms');
  options.sort((a,b)=>priority.indexOf(a.kind)-priority.indexOf(b.kind));
  run=service.choose({runId,controllerAccountId:characters[0].accountId,optionNodeId:(checkpointBoss??options[0]).nodeId});
 }
 assert(run.phase!=='awaiting_choice','The calibration run must finish at its first Endurance boss checkpoint');
 const terminal=run.graph.nodes.find(node=>node.nodeId===run.currentNodeId);
 return {clear:run.phase==='completed',boss:run.graph.nodes.find(node=>node.kind==='boss')?.contentId,
  terminalDepth:terminal?.depth??-1,terminalKind:terminal?.kind??'unknown'};
}

// ── 4. Clear rates per tier and per boss ────────────────────────────
/** 40 deterministic seeds, matching the published regional calibration, so the two are
 * directly comparable. Raise it with FROSTMARCH_CALIBRATION_SAMPLES to check that a
 * result is not an artifact of how the 50/50 boss roll happens to fall across 40 seeds. */
const SAMPLES=Math.max(20,Math.trunc(Number(process.env.FROSTMARCH_CALIBRATION_SAMPLES))||40);
const failures:string[]=[];
for(const tier of [1,2,3] as const){try{
 const roster=calibratedRoster(tier);
 const results=Array.from({length:SAMPLES},(_,seed)=>runOne(tier,seed,roster));
 const clears=results.filter(row=>row.clear).length;
 const bossResults:Record<string,{clears:number;attempts:number}>=Object.fromEntries([...new Set(results.map(row=>row.boss))].map(boss=>{
  const subset=results.filter(row=>row.boss===boss);
  return [String(boss),{clears:subset.filter(row=>row.clear).length,attempts:subset.length}];
 }));
 const terminalSummary=Object.fromEntries([...new Set(results.map(row=>row.terminalDepth+':'+row.terminalKind))]
  .map(key=>[key,results.filter(row=>row.terminalDepth+':'+row.terminalKind===key).length]));
 console.log('FROSTMARCH_TIER_AUDIT '+JSON.stringify({
  id:ID,tier,clears,samples:SAMPLES,gearLevel:roster[0].level,
  minPower:regularDungeonTierRequiredPower(def,tier),calibrationPower:regularDungeonTierCalibrationPower(def,tier),
  terminalSummary,bossResults,
  roster:roster.map(row=>({cp:row.cp,role:row.snapshot.readiness.role,readiness:Number(row.ready.toFixed(2))})),
 }));
 assert.equal(Object.keys(bossResults).length,2,'Both Shiverlake bosses must stay reachable');
 assert.equal(Object.values(bossResults).reduce((sum,row)=>sum+row.attempts,0),SAMPLES);
 assert.ok(Object.values(bossResults).every(row=>row.attempts>=10),'Both bosses need representative coverage in the batch');
 // The same deliberately wide synthetic bands the published regions are guarded by:
 // Tier I welcoming, Tier II accessible, Tier III meaningfully hard but not a dead end.
 const [lower,upper]=tier===1?[.75,1]:tier===2?[.55,.95]:[.25,.8];
 const rate=clears/SAMPLES;
 assert.ok(rate>=lower&&rate<=upper,
  `Frostmarch Tier ${tier} clear rate ${clears}/${SAMPLES} (${(rate*100).toFixed(1)}%) fell outside the intended synthetic band ${lower*100}-${upper*100}%`);
 const bossRates=Object.values(bossResults).map(row=>row.clears/row.attempts);
 assert.ok(Math.abs(bossRates[0]-bossRates[1])<=.45,
  `A random Frostmarch boss roll must not be a difficulty lottery: ${JSON.stringify(bossResults)}`);
 if(tier===3)for(const [boss,result] of Object.entries(bossResults))
  assert.ok(result.clears>=Math.max(3,Math.round(result.attempts*.1)),`Tier III boss ${boss} has become effectively unbeatable in calibration: ${result.clears}/${result.attempts}`);
}catch(error){failures.push('T'+tier+': '+String(error));}}
assert.deepEqual(failures,[],'All three Frostmarch tiers must pass their calibration and boss-lottery guards');
console.log('PASS: Frostmarch re-levelling, boss reward identity and three-tier clear-rate calibration');
