/**
 * World Boss balance on real characters.
 *
 * Every fighter here is a real save in the live Equipment 2.0 catalogue,
 * compiled by the production path and fought on the shared engine. The test
 * pins what the balance promises:
 *
 *   1. a lone character of ANY class can take part (lasts a meaningful time);
 *   2. an on-band reference party holds Armored and Exposed, and Enraged is the
 *      dangerous phase;
 *   3. gear, a companion and the tonic each make the party stronger;
 *   4. an extra character never lowers what the account is credited with;
 *   5. the frozen Impact benchmarks equal what the engine produces today.
 *
 * Run from `backend`. `WB_WRITE_BENCHMARKS=1` rewrites the benchmark block in
 * world-boss-balance-v108.ts instead of comparing against it.
 */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import type {ClassId} from '../../../apps/mobile/src/core/types';
import {WORLD_BOSS_BANDS_V108,WORLD_BOSS_PARTY_LIMIT_V108,WORLD_BOSS_ROLE_BENCHMARKS_V108,worldBossImpactV108,worldBossRosterBenchmarkV108,
 type WorldBossRoleV108} from '../../src/server/combat/v2/world-boss-balance-v108';
import {fightWorldBossV112,playWorldBossAttemptV112} from '../../src/server/combat/v2/world-boss-fight-v112';
import {WB_ALL_CLASSES,WB_BOSSES,WB_PHASES,WB_REFERENCE_PARTIES,WB_ROLE,wbParty,type WbMember} from './world-boss-fixtures-v112';

const SEEDS=['a','b','c','d','e','f','g','h'];
const REFERENCE_CLASS:Readonly<Record<WorldBossRoleV108,ClassId>>={tank:'IRONWARDEN',damage:'WAYFINDER',support:'STONECALLER'};
const ROLES:readonly WorldBossRoleV108[]=['tank','damage','support'];
const mean=(xs:readonly number[])=>xs.reduce((a,b)=>a+b,0)/xs.length;

/** The reference party of this size, with its first slot swapped for `role` when the party has no such member. */
function partyWith(size:number,role:WorldBossRoleV108):ClassId[]{
 const base=[...WB_REFERENCE_PARTIES[size-1]];
 if(!base.some(c=>WB_ROLE[c]===role))base[0]=REFERENCE_CLASS[role];
 return base;
}
/** Mean boss HP one `role` character removes in a party of `size`. */
function measure(bossId:typeof WB_BOSSES[number],phase:typeof WB_PHASES[number],size:number,role:WorldBossRoleV108):number{
 const classes=partyWith(size,role),fighters=wbParty(bossId,classes.map(classId=>({classId})));
 return Math.round(mean(SEEDS.map(seed=>{
  const f=fightWorldBossV112({bossId,phase,fighters,seed:'bench-'+seed,eventId:'BENCH'});
  const total=f.perCharacter.reduce((n,p)=>n+p.damageDone,0);
  // Members of the same role share one reference: their average.
  const mine=f.perCharacter.filter((_,n)=>WB_ROLE[classes[n]]===role);
  return total>0?f.localBossHpLoss*mean(mine.map(p=>p.damageDone))/total:0;
 })));
}

// 5. Benchmarks.
const measured=Object.fromEntries(WB_BOSSES.map(bossId=>[bossId,Object.fromEntries(WB_PHASES.map(phase=>[phase,
 [1,2,3,4,5].map(size=>Object.fromEntries(ROLES.map(role=>[role,measure(bossId,phase,size,role)])))]))]));
if(process.env.WB_WRITE_BENCHMARKS==='1'){
 const file=join(process.cwd(),'src/server/combat/v2/world-boss-balance-v108.ts'),source=readFileSync(file,'utf8');
 const eol=source.includes('\r\n')?'\r\n':'\n';
 const block=WB_BOSSES.map(bossId=>' '+bossId+':{'+eol+WB_PHASES.map(phase=>'  '+phase+':['+
  (measured[bossId][phase] as Record<string,number>[]).map(row=>'{tank:'+row.tank+',damage:'+row.damage+',support:'+row.support+'}').join(',')+'],').join(eol)+eol+' },').join(eol);
 const next=source.replace(/( \/\/ BENCHMARKS:BEGIN\r?\n)[\s\S]*?( \/\/ BENCHMARKS:END)/,(_,a,b)=>a+block+eol+b);
 assert.notEqual(next,source,'benchmark block not found');
 writeFileSync(file,next);
 console.log('world boss benchmarks rewritten; rebuild and run again to verify');
 process.exit(0);
}
assert.deepEqual(measured,JSON.parse(JSON.stringify(WORLD_BOSS_ROLE_BENCHMARKS_V108)),'benchmark drift: the engine no longer produces the frozen reference damage (WB_WRITE_BENCHMARKS=1 after a deliberate balance change)');

let fights=0;
for(const bossId of WB_BOSSES){
 // 1. Anyone can take part alone.
 for(const classId of WB_ALL_CLASSES)for(const phase of WB_PHASES){
  const f=fightWorldBossV112({bossId,phase,fighters:wbParty(bossId,[{classId}]),seed:'solo-'+bossId+phase,eventId:'BAL'});fights++;
  assert.ok(f.localBossHpLoss>0,`${bossId}/${phase}: lone ${classId} deals no damage`);
  assert.ok(f.wipedAtMs===null||f.wipedAtMs>=20_000,`${bossId}/${phase}: lone ${classId} falls after ${f.wipedAtMs} ms`);
 }
 // 2. Reference parties.
 WB_REFERENCE_PARTIES.forEach((classes,i)=>{
  const fighters=wbParty(bossId,classes.map(classId=>({classId})));
  const run=(phase:typeof WB_PHASES[number])=>SEEDS.map(seed=>{fights++;return fightWorldBossV112({bossId,phase,fighters,seed:'ref-'+seed,eventId:'BAL'});});
  const armored=run('armored'),exposed=run('exposed'),enraged=run('enraged');
  const alive=(fs:typeof armored)=>mean(fs.map(f=>f.survivors/classes.length));
  const lasted=(fs:typeof armored)=>mean(fs.map(f=>f.wipedAtMs??f.durationMs));
  if(classes.length>1){
   assert.ok(alive(armored)>=.8,`${bossId}: party of ${classes.length} should hold Armored (${alive(armored).toFixed(2)} alive)`);
   assert.ok(alive(exposed)>=.7,`${bossId}: party of ${classes.length} should mostly hold Exposed (${alive(exposed).toFixed(2)} alive)`);
  }
  // Strict for every party the mode fields today. For the larger sizes kept for later, one character lost by chance in
  // eight fights is allowed: since two-handed weapons were removed (#2759) a party of four holds all three phases of Sunscar.
  const chance=classes.length>WORLD_BOSS_PARTY_LIMIT_V108?1/classes.length/2:0;
  assert.ok(alive(enraged)<=alive(armored)+chance&&lasted(enraged)<=lasted(armored),`${bossId}: Enraged must be the dangerous phase for a party of ${classes.length}`);
  assert.ok(lasted(enraged)>=30_000,`${bossId}: Enraged ends a party of ${classes.length} too fast (${lasted(enraged)} ms)`);
  // The benchmark describes this party, so its Impact sits around 1.
  for(const [phase,fs] of [['armored',armored],['exposed',exposed],['enraged',enraged]] as const){
   const impact=mean(fs.map(f=>f.localBossHpLoss))/worldBossRosterBenchmarkV108(bossId,phase,classes.map(c=>WB_ROLE[c]));
   assert.ok(impact>.8&&impact<1.25,`${bossId}/${phase}: reference party of ${classes.length} scores Impact ${impact.toFixed(2)}`);
  }
  // More characters remove more boss HP.
  if(i>0){
   const smaller=wbParty(bossId,WB_REFERENCE_PARTIES[i-1].map(classId=>({classId})));
   const before=mean(SEEDS.map(seed=>fightWorldBossV112({bossId,phase:'armored',fighters:smaller,seed:'ref-'+seed,eventId:'BAL'}).localBossHpLoss));
   assert.ok(mean(armored.map(f=>f.localBossHpLoss))>before,`${bossId}: a party of ${classes.length} must out-damage a party of ${classes.length-1}`);
  }
 });
 // 3. Gear, companion and tonic each matter.
 const trio:WbMember[]=WB_REFERENCE_PARTIES[2].map(classId=>({classId}));
 const total=(members:readonly WbMember[],tonicItemId:string|null=null)=>mean(SEEDS.map(seed=>{fights++;
  return fightWorldBossV112({bossId,phase:'exposed',fighters:wbParty(bossId,members),tonicItemId,seed:'gear-'+seed,eventId:'BAL'}).localBossHpLoss;}));
 const geared=total(trio);
 assert.ok(geared>total(trio.map(m=>({...m,bare:true})))*1.5,bossId+': worn equipment must matter');
 const withCompanions=wbParty(bossId,trio.map((m,n)=>({...m,companionId:'UNIT_00'+(n+1)})));
 assert.deepEqual(withCompanions.map(f=>f.companionId),['UNIT_001','UNIT_002','UNIT_003'],'every character brings its own companion');
 const assisted=SEEDS.map(seed=>fightWorldBossV112({bossId,phase:'exposed',fighters:withCompanions,seed:'gear-'+seed,eventId:'BAL'}));
 assert.ok(assisted.every(f=>withCompanions.every(c=>f.combat.events.some(e=>e.actorId===c.characterId&&String(e.abilityId).endsWith(':'+c.companionId+':assist')))),bossId+': every companion acts in the fight');
 assert.ok(mean(assisted.map(f=>f.localBossHpLoss))>=geared,bossId+': companions never make the party weaker');
 // One companion cannot stand beside two characters.
 assert.deepEqual(wbParty(bossId,trio.map(m=>({...m,companionId:'UNIT_001'}))).map(f=>f.companionId),['UNIT_001',null,null]);
 assert.ok(total(trio,'GREATER_VIGOR_TONIC')>geared,bossId+': the Vigor tonic raises party damage');
 // One tonic reaches every fighter.
 const drank=fightWorldBossV112({bossId,phase:'exposed',fighters:wbParty(bossId,trio),tonicItemId:'GREATER_WARD_TONIC',seed:'t',eventId:'BAL'});
 assert.ok(drank.combat.players.every(p=>p.definition.alchemyModifiers!==undefined),bossId+': the tonic applies to the whole party');
 // 4. Credit floor and determinism.
 for(const classes of WB_REFERENCE_PARTIES){
  const input={bossId,phase:'enraged' as const,fighters:wbParty(bossId,classes.map(classId=>({classId}))),seed:'floor-'+bossId,eventId:'BAL'};
  const one=playWorldBossAttemptV112(input),two=playWorldBossAttemptV112(input);fights+=2;
  assert.ok(one.result.matchedSubsetMaximum>=one.result.localBossHpLoss);
  assert.deepEqual(one.result,two.result,'the same seed and party always produce the same result');
  assert.deepEqual(one.replay,two.replay);
  const impact=worldBossImpactV108(Math.floor(one.result.matchedSubsetMaximum),worldBossRosterBenchmarkV108(bossId,'enraged',one.result.roles));
  assert.ok(impact>0&&impact<=1.4,`${bossId}: reference party of ${classes.length} lands Impact ${impact}`);
 }
}
// 6. Under-level and ungeared parties: the Guard blunts their hits but never erases them, and bringing
//    another character never lowers what the account is credited with.
for(const bossId of WB_BOSSES){
 const level=WORLD_BOSS_BANDS_V108[bossId].level-10;
 const all=wbParty(bossId,WB_REFERENCE_PARTIES[4].map(classId=>({classId,level})));
 let credit=0;
 for(let n=1;n<=5;n++)for(const phase of WB_PHASES){
  const fighters=all.slice(0,n);
  const fight=fightWorldBossV112({bossId,phase,fighters,seed:'under-'+bossId,eventId:'BAL'});fights++;
  assert.ok(fight.localBossHpLoss>0,`${bossId}/${phase}: ${n} under-level characters deal no damage`);
  if(phase==='armored'){
   const best=playWorldBossAttemptV112({bossId,phase,fighters,seed:'under-'+bossId,eventId:'BAL'}).result.matchedSubsetMaximum;
   assert.ok(best>=credit,`${bossId}: character ${n} lowered the credit (${best} < ${credit})`);credit=best;
  }
 }
 for(const phase of WB_PHASES){
  const bare=fightWorldBossV112({bossId,phase,fighters:wbParty(bossId,WB_REFERENCE_PARTIES[2].map(classId=>({classId,bare:true}))),seed:'bare',eventId:'BAL'});fights++;
  assert.ok(bare.localBossHpLoss>0,`${bossId}/${phase}: characters without equipment deal no damage`);
 }
}
console.log(`world-boss-balance-v112: PASS (${fights} fights on real characters, ${WB_BOSSES.length*WB_PHASES.length*5*3} benchmark cells)`);
