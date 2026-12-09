/**
 * Hidden World Boss V108 balance evidence for parties of one, two and three
 * owned characters on the shared Combat 2.0 engine. Synthetic ten-slot
 * characters; nothing here is a live value, a payout or a settlement.
 */
import {strict as assert} from 'node:assert';
import {CLASS_ROLES_V2,type ClassIdV2} from '../build-contract';
import {fightWorldBossV108,type HarnessMemberV108} from './world-boss-fight-harness-v108';
import {WORLD_BOSS_BALANCE_V108_LIVE,WORLD_BOSS_ROLE_BENCHMARKS_V108,WORLD_BOSS_ROSTER_PRESSURE_V108,
 worldBossCreditedDamageV108,worldBossImpactV108,worldBossRosterBenchmarkV108,worldBossLocalProfileV108,
 worldBossGuardMaxV108,type WorldBossRoleV108} from '../world-boss-balance-v108';

assert.equal(WORLD_BOSS_BALANCE_V108_LIVE,false);
const bosses=['hollowroot','sunscar','frostmarch'] as const;
const phases=['armored','exposed','enraged'] as const;
const m=(classId:ClassIdV2,grade:0|1=0,spec:0|1=0):HarnessMemberV108=>({classId,grade,spec});
const T=m('IRONWARDEN'),D=m('WAYFINDER'),S=m('STONECALLER');
const seedOf=(bossId:string,phase:string)=>'WB108_BENCH_'+bossId+'_'+phase;
const round100=(n:number)=>Math.round(n/10)*10;

// 1. The frozen role benchmarks are exactly what the engine produces.
let benchCells=0;
const benchmarkDrift:Array<{bossId:string;phase:string;size:number;role:WorldBossRoleV108;expected:number;actual:number;deltaPct:number}>=[];
const reference=new Map<string,ReturnType<typeof fightWorldBossV108>>();
const run=(bossId:typeof bosses[number],phase:typeof phases[number],members:readonly HarnessMemberV108[])=>{
 const key=[bossId,phase,...members.map(x=>x.classId+x.grade+x.spec)].join('|');
 let hit=reference.get(key);
 if(!hit){hit=fightWorldBossV108({bossId,phase,members,seed:seedOf(bossId,phase)});reference.set(key,hit);}
 return hit;
};
const shares=(r:ReturnType<typeof fightWorldBossV108>)=>{
 const total=r.perCharacter.reduce((n,p)=>n+p.damageDone,0)||1;
 return Object.fromEntries(r.perCharacter.map(p=>[p.role,r.localBossHpLoss*p.damageDone/total])) as Record<WorldBossRoleV108,number>;
};
for(const bossId of bosses)for(const phase of phases){
 const frozen=WORLD_BOSS_ROLE_BENCHMARKS_V108[bossId][phase];
 const solo={tank:shares(run(bossId,phase,[T])).tank,damage:shares(run(bossId,phase,[D])).damage,support:shares(run(bossId,phase,[S])).support};
 const td=shares(run(bossId,phase,[T,D])),ds=shares(run(bossId,phase,[D,S]));
 const duo={tank:td.tank,damage:(td.damage+ds.damage)/2,support:ds.support};
 const trio=shares(run(bossId,phase,[T,D,S]));
 [solo,duo,trio].forEach((row,i)=>(['tank','damage','support'] as const).forEach(role=>{
  const actual=round100(row[role]),expected=frozen[i][role];
  assert.ok(Number.isFinite(actual)&&actual>0);
  if(actual!==expected)benchmarkDrift.push({bossId,phase,size:i+1,role,expected,actual,deltaPct:Math.round((actual/expected-1)*10000)/100});
  assert.ok(frozen[i][role]>0);benchCells++;
 }));
}
assert.equal(benchCells,81);
// Emit the entire matched-seed drift inventory before preserving the exact frozen gate.
console.log('WORLD_BOSS_V108_BENCHMARK_DRIFT '+JSON.stringify({benchCells,changed:benchmarkDrift.length,rows:benchmarkDrift}));
assert.deepEqual(benchmarkDrift,[],'Frozen World Boss benchmarks drifted; explicit review required before recalibration');

// 2. Deterministic: the same frozen attempt replays to the same result.
assert.deepEqual(fightWorldBossV108({bossId:'hollowroot',phase:'exposed',members:[T,D,S],seed:seedOf('hollowroot','exposed')}).review.combat,
 run('hollowroot','exposed',[T,D,S]).review.combat);

// 3. Threat depends on party size only, never on the attackers' gear or class.
for(const bossId of bosses)for(const phase of phases){
 const p1=worldBossLocalProfileV108(bossId,phase,1),p2=worldBossLocalProfileV108(bossId,phase,2),p3=worldBossLocalProfileV108(bossId,phase,3);
 assert.ok(p1.stats.attackPower<p2.stats.attackPower&&p2.stats.attackPower<p3.stats.attackPower);
 assert.ok(Math.abs(p1.stats.attackPower/p3.stats.attackPower-WORLD_BOSS_ROSTER_PRESSURE_V108[0])<.01);
 assert.ok(worldBossGuardMaxV108(bossId,1)<worldBossGuardMaxV108(bossId,2)&&worldBossGuardMaxV108(bossId,2)<worldBossGuardMaxV108(bossId,3));
 for(const grade of [0,1] as const){
  const boss=fightWorldBossV108({bossId,phase,members:[m('RAVAGER',grade)],seed:seedOf(bossId,phase)}).review.combat.enemies[0].definition;
  assert.equal(boss.stats.attackPower,p1.stats.attackPower);
 }
}
assert.throws(()=>worldBossLocalProfileV108('hollowroot','exposed',4));
assert.throws(()=>worldBossLocalProfileV108('hollowroot','exposed',0));

// 4. Every class can take part alone: it contributes, breaks the Guard and
//    earns a meaningful, bounded Impact against its own role's benchmark.
const classes=Object.keys(CLASS_ROLES_V2) as ClassIdV2[];
const soloImpacts:number[]=[];
let soloCases=0;
for(const bossId of bosses)for(const phase of phases)for(const classId of classes){
 const r=run(bossId,phase,[m(classId)]);
 const role=CLASS_ROLES_V2[classId] as WorldBossRoleV108;
 const impact=worldBossImpactV108(worldBossCreditedDamageV108(r.localBossHpLoss,r.localBossHpLoss),
  worldBossRosterBenchmarkV108(bossId,phase,[role]));
 assert.ok(r.localBossHpLoss>0,`solo ${classId} deals no damage to ${bossId}/${phase}`);
 assert.ok(r.guardBroken>=1,`solo ${classId} never breaks the Guard of ${bossId}/${phase}`);
 assert.ok(r.wipedAtMs===null||r.wipedAtMs>=15_000,`solo ${classId} falls too fast against ${bossId}/${phase}: ${r.wipedAtMs}`);
 assert.ok(impact>=.35&&impact<=1.4,`solo ${classId} impact ${impact} out of band for ${bossId}/${phase}`);
 soloImpacts.push(impact);soloCases++;
}
assert.equal(soloCases,81);

// 5. Two and three characters: the reference parties hold in Armored and
//    Exposed, Enraged presses common gear, and better gear always helps.
const summary:Record<string,unknown>={};
for(const bossId of bosses)for(const phase of phases){
 const solo=run(bossId,phase,[D]),duo=run(bossId,phase,[D,S]),trio=run(bossId,phase,[T,D,S]);
 const epicTrio=run(bossId,phase,[m('IRONWARDEN',1),m('WAYFINDER',1),m('STONECALLER',1)]);
 if(phase!=='enraged'){
  assert.ok(duo.survivors>=1,`reference duo wiped in ${bossId}/${phase}`);
  assert.ok(trio.survivors>=2,`reference trio lost two in ${bossId}/${phase}`);
 }
 assert.ok(epicTrio.localBossHpLoss>trio.localBossHpLoss,`epic gear does not help in ${bossId}/${phase}`);
 assert.ok(epicTrio.survivors>=trio.survivors);
 // A party without a tank or support is a real gamble: it must fall before the end.
 const glass=run(bossId,phase,[D,m('RAVAGER'),m('HEXWEAVER')]);
 if(phase==='enraged')assert.equal(glass.survivors,0,`three damage dealers survive Enraged ${bossId}`);
 // Subset floor: bringing more characters never lowers the account's credit.
 const subsets=[[T],[D],[S],[T,D],[T,S],[D,S]].map(x=>run(bossId,phase,x).localBossHpLoss);
 const credited=worldBossCreditedDamageV108(trio.localBossHpLoss,Math.max(trio.localBossHpLoss,...subsets));
 assert.ok(credited>=Math.floor(Math.max(...subsets)));
 const duoCredit=worldBossCreditedDamageV108(duo.localBossHpLoss,Math.max(duo.localBossHpLoss,run(bossId,phase,[D]).localBossHpLoss,run(bossId,phase,[S]).localBossHpLoss));
 assert.ok(duoCredit>=Math.floor(solo.localBossHpLoss));
 // Reference parties sit at Impact 1.0 by construction, at every size.
 const impacts=[
  worldBossImpactV108(Math.floor(solo.localBossHpLoss),worldBossRosterBenchmarkV108(bossId,phase,['damage'])),
  worldBossImpactV108(Math.floor(trio.localBossHpLoss),worldBossRosterBenchmarkV108(bossId,phase,['tank','damage','support'])),
 ];
 impacts.forEach(v=>assert.ok(v>=.95&&v<=1.05,`reference impact ${v} in ${bossId}/${phase}`));
 summary[bossId+'/'+phase]={soloDamage:Math.round(solo.localBossHpLoss),soloWipeS:solo.wipedAtMs===null?null:Math.round(solo.wipedAtMs/1000),
  duoDamage:Math.round(duo.localBossHpLoss),duoAlive:duo.survivors,trioDamage:Math.round(trio.localBossHpLoss),trioAlive:trio.survivors,
  epicTrioDamage:Math.round(epicTrio.localBossHpLoss),credited};
}
assert.throws(()=>worldBossCreditedDamageV108(100,50));
assert.throws(()=>worldBossImpactV108(1,0));
assert.equal(worldBossImpactV108(1e9,1000),1.4);

const sorted=[...soloImpacts].sort((a,b)=>a-b);
console.log(JSON.stringify({kind:'WORLD_BOSS_V108_BALANCE_NOT_LIVE',benchCells,soloCases,
 soloImpact:{min:sorted[0],median:sorted[Math.floor(sorted.length/2)],max:sorted[sorted.length-1]},summary}));
console.log('WORLD_BOSS_V108_BALANCE: 1-3 owned characters on the shared Combat 2.0 engine; party-size threat, role benchmarks, subset credit floor; nothing live');
