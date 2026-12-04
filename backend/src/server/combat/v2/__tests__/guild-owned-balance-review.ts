import {GUILD_BOSS_REWARD_REFERENCE_V2,halveGuildEventRewardReviewV2,participationCoverageReviewV2} from '../guild-boss-reward-calibration-review';
/** Synthetic calibration only. Actual compiled ten-slot builds; no live
 * guild kit, player sample, reward, artificial roster multiplier or payout.
 * Emit all results instead of asserting an unmeasured tuning target. */
import {strict as assert} from 'node:assert';
import {setup,bosses,profiles} from './ten-slot-boss-fixture';
import {preparePartyEventEquipmentActorReviewV2} from '../unified-equipment-encounter';
import {compileExactEquipmentTraitSourceV2} from '../equipment-trait-exact-copy-adapter';
import {reviewGuildOwnedCombatV2,readIssuedGuildReviewEvidenceV2,type GuildOwnedRosterWitnessV2} from '../guild-owned-combat-review';
import {enemyV2SnapshotDigest} from '../enemy-engine-authority';
import type {CombatInput} from '../../types';
const lineups=[
 ['IRONWARDEN','RAVAGER','DAWNKEEPER'],
 ['BASTION','WAYFINDER','STONECALLER'],
 ['DREADGUARD','KNIFE_DANCER','DAWNKEEPER'],
 ['IRONWARDEN','HEXWEAVER','STONECALLER'],
] as const;
// Use catalog roles, not assumed class names.
import {CLASS_ROLES_V2} from '../build-contract';
const order=['tank','damage','support'];
const masks=[1,2,4,3,5,6,7];
const samples:{region:string;profile:string;lineup:number;seed:number;roster:string;size:number;netDamage:number;survivors:number;durationMs:number;healEvents:number;shieldEvents:number}[]=[];
for(const [lineupIndex,lineup] of lineups.entries()){
 const classes=[...lineup].sort((a,b)=>order.indexOf(CLASS_ROLES_V2[a])-order.indexOf(CLASS_ROLES_V2[b]));
 assert.deepEqual(classes.map(c=>CLASS_ROLES_V2[c]),order);
 for(const boss of [bosses[0],bosses[2],bosses[5]])for(const profile of profiles)for(const seedIndex of [0,1] as const){
  const fixtures=classes.map(c=>setup(c,seedIndex,boss,profile));
  const owner='QA_BALANCE_OWNER';
  const all=fixtures.map(f=>({actor:preparePartyEventEquipmentActorReviewV2(f.actor,f.build,f.runtime,true).actor,source:compileExactEquipmentTraitSourceV2(f.build,f.runtime,{...f.signedPort,accountId:owner})}));
  const enemy=fixtures[0].input.enemies[0];
  const seed='QA_GUILD_BALANCE_'+lineupIndex+'_'+boss.id+'_'+profile.rarity+'_'+seedIndex;
  for(const mask of masks){
   const selected=all.filter((_,i)=>(mask&(1<<i))!==0);
   const combat:CombatInput={seed,players:selected.map(a=>a.actor),enemies:[enemy],maxDurationMs:180000};
   const sources=selected.map(a=>a.source);
   const witness:GuildOwnedRosterWitnessV2={source:'guild-owned-boss-review-v2',accountId:owner,guildId:'QA_BALANCE_GUILD',encounterId:'QA_GUILD_BALANCE_'+mask,revision:1,combatDigest:enemyV2SnapshotDigest(combat),roster:sources.map(s=>({actorId:s.actorId,characterId:s.characterId,receiptRevision:s.revision,equipmentReceiptDigest:s.equipmentReceiptDigest}))};
   const replay=reviewGuildOwnedCombatV2({witness,combat,sources,focusCharacterId:sources[0].characterId,port:{verifyFrozen:()=>true}},true);
   const evidence=readIssuedGuildReviewEvidenceV2(replay);assert.ok(evidence);
   const netDamage=evidence.bossMaxHp-evidence.bossFinalHp;
   assert.ok(Number.isFinite(netDamage)&&netDamage>=0&&netDamage<=evidence.bossMaxHp);
   const allyIds=new Set(replay.actors.filter(a=>a.team==='players').map(a=>a.id));
   samples.push({region:boss.region,profile:profile.rarity,lineup:lineupIndex,seed:seedIndex,roster:selected.map(a=>a.actor.role).join('+'),size:selected.length,netDamage,survivors:replay.finalStates.filter(s=>allyIds.has(s.actorId)&&!s.downed).length,durationMs:replay.durationMs,healEvents:replay.events.filter(e=>e.type==='heal'||e.type==='hot_tick').length,shieldEvents:replay.events.filter(e=>e.type==='shield').length});
  }
 }
}
assert.equal(samples.length,336);
const median=(xs:number[])=>{const s=[...xs].sort((a,b)=>a-b),mid=Math.floor(s.length/2);return s.length%2?s[mid]:(s[mid-1]+s[mid])/2;};
const groups=Array.from(new Set(samples.map(s=>s.region+':'+s.profile)));
for(const group of groups){
 const rows=samples.filter(s=>s.region+':'+s.profile===group);
 for(const size of [1,2,3]){const r=rows.filter(s=>s.size===size);console.log(JSON.stringify({group,size,count:r.length,medianDamage:median(r.map(x=>x.netDamage)),zeroDamage:r.filter(x=>x.netDamage===0).length,medianSurvivors:median(r.map(x=>x.survivors)),medianDurationMs:median(r.map(x=>x.durationMs)),participationCoverage:participationCoverageReviewV2(r.map(x=>x.netDamage))}));}
}
for(const row of samples)console.log(JSON.stringify(row));
const rewards=GUILD_BOSS_REWARD_REFERENCE_V2.map(r=>halveGuildEventRewardReviewV2(r));
assert.equal(rewards.reduce((sum,r)=>sum+r.personalGold,0),875);
assert.equal(rewards.reduce((sum,r)=>sum+r.eventCurrency,0),350);
assert.ok(rewards.every(r=>!r.approvedForPayout));
assert.deepEqual(rewards[0].rounding,['candy','MOSS_FIBER']);
assert.deepEqual(participationCoverageReviewV2([0,333,334,1000]),{samples:4,referenceFloor:1000,oneAttempt:1,threeIdenticalAttempts:2,zeroDamage:1,diagnosticOnly:true});
console.log(JSON.stringify({reference:'historical mobile catalog, not verified production',rewardCandidates:rewards}));
console.log('PASS: 336 synthetic owned-roster review scenarios; calibration results require review, not live balance approval');
