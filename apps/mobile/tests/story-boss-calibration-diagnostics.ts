// Diagnostic-only calibration. Existing regression assertions remain authoritative.
import {CLASSES} from '../src/content/classes';
import {fallenKnightPlayerSnapshot,fallenKnightTonic,sandTyrantPlayerSnapshot,frostWyrmPlayerSnapshot,fallenKnightGearReadiness,sandTyrantGearReadiness,frostWyrmGearReadiness} from '../src/core/game';
import {fallenKnightEncounter,SAND_TYRANT_ENCOUNTER,FROST_WYRM_ENCOUNTER,FROST_WYRM_LAUNCH60_CALIBRATION_CANDIDATE,simulateStoryBossBattle,type StoryBossEncounter} from '../src/core/story-boss';
import {REGIONAL_COMBAT_FIXTURES,regionalCombatFixture} from '../src/core/regional-combat-fixtures';
import type {GameState,ClassId} from '../src/core/types';
import {eq2Outfit,wearCommon,withSunscarKit,withFrostmarchKit} from './eq2-boss-fixtures';

const NOW=Date.UTC(2026,10,3,12,0,0),N=48;
const HOLDOUT=192,CONFIRM=384;
// Candidate policies affect only a positive gear-tier gap. These are diagnostic,
// not runtime values; compare with the current .15/.15/.25 readiness curve.
const PENALTIES=[{out:.20,speed:.20,incoming:.35},{out:.24,speed:.24,incoming:.40},{out:.30,speed:.30,incoming:.50}] as const;
type Penalty=typeof PENALTIES[number];
const cases=[
 {region:'KINGS_ROAD',level:25,tier:2,boss:fallenKnightEncounter(),prefix:'fallen',tonics:['VIGOR_TONIC','WARD_TONIC','HARMONY_TONIC'],kit:(s:GameState)=>s,snapshot:fallenKnightPlayerSnapshot},
 {region:'MIRAGE_BASIN',level:45,tier:4,boss:SAND_TYRANT_ENCOUNTER,prefix:'sand-tyrant',tonics:['GREATER_VIGOR_TONIC','GREATER_WARD_TONIC','GREATER_HARMONY_TONIC'],kit:withSunscarKit,snapshot:sandTyrantPlayerSnapshot},
 {region:'WYRMSPINE',level:70,tier:5,boss:FROST_WYRM_ENCOUNTER,prefix:'frost-wyrm',tonics:['OATH_VIGOR_TONIC','OATH_WARD_TONIC','OATH_HARMONY_TONIC'],kit:withFrostmarchKit,snapshot:frostWyrmPlayerSnapshot},
];
// Keep historical fixture results comparable, then calibrate at the intended launch checkpoints.
const variants=[...cases.map(c=>({...c,profile:'historical'})),...cases.map(c=>({...c,profile:'launch',level:c.prefix==='frost-wyrm'?60:c.level,boss:c.prefix==='frost-wyrm'?FROST_WYRM_LAUNCH60_CALIBRATION_CANDIDATE:c.boss})),{...cases[0],profile:'current-entry',level:20}];
for(const c of variants){
 for(const cls of CLASSES){
  const id=cls.id,base=regionalCombatFixture(REGIONAL_COMBAT_FIXTURES.find(r=>r.regionId===c.region)!,'prepared',id);
  const wear=(tier:number,q:number)=>wearCommon(base,eq2Outfit(id,cls.role,tier,c.level),q,c.level);
  const carry=(s:GameState)=>({...s,inventory:{...s.inventory,stacks:[...s.inventory.stacks,...c.tonics.map(itemId=>({itemId,quantity:1}))]}}) as GameState;
  const states={q50:c.kit(wear(c.tier,50)),q25:c.kit(wear(c.tier,25)),lower50:c.kit(wear(c.tier-1,50)),lower60:c.kit(wear(c.tier-1,60)),bare:wear(c.tier,50)};
  const snapshots=Object.fromEntries(Object.entries(states).map(([k,s])=>[k,[undefined,...c.tonics].map(t=>c.snapshot(carry(s),fallenKnightTonic(carry(s),t)))]));
  const seeds=Array.from({length:N},(_,i)=>c.prefix==='fallen'?states.q50.character!.id+':FALLEN_KNIGHT_STORY:'+(NOW+(i+1)*61003):c.prefix+':'+id+':'+(i+1));
  const holdoutSeeds=Array.from({length:HOLDOUT},(_,i)=>'boss-calibration-holdout:'+c.prefix+':'+c.level+':'+id+':'+(i+1));
  const confirmationSeeds=Array.from({length:CONFIRM},(_,i)=>'boss-calibration-confirmation-v3:'+c.prefix+':'+c.level+':'+id+':'+(i+1));
  const readiness=c.prefix==='fallen'?fallenKnightGearReadiness:c.prefix==='sand-tyrant'?sandTyrantGearReadiness:frostWyrmGearReadiness;
  const gaps=Object.fromEntries(Object.entries(states).map(([k,v])=>[k,readiness(v)]));
  const measure=(boss:StoryBossEncounter,key:keyof typeof states,index:number,sample=seeds,penalty?:Penalty)=>{
   const original=snapshots[key][index],g=gaps[key];
   const player=penalty&&g.tierGap>0?{...original,damageMultiplier:original.damageMultiplier*Math.max(.70,1-g.tierGap*penalty.out)/g.outgoingDamageMultiplier,actionSpeedMultiplier:original.actionSpeedMultiplier*Math.max(.70,1-g.tierGap*penalty.speed)/g.actionSpeedMultiplier,incomingDamageMultiplier:original.incomingDamageMultiplier*(1+g.tierGap*penalty.incoming)/g.incomingDamageMultiplier}:original;
   let wins=0,duration=0;
   for(const seed of sample){const b=simulateStoryBossBattle(boss,player,seed,'story');wins+=Number(b.won);duration+=b.durationMs;}
   return {wins:wins*12/sample.length,seconds:duration/sample.length/1000};
  };
  const all=(boss:StoryBossEncounter,key:keyof typeof states,sample=seeds)=>[1,2,3].map(i=>measure(boss,key,i,sample));
  const best=(rows:{wins:number}[])=>Math.max(...rows.map(x=>x.wins));
  const report=(boss:StoryBossEncounter,sample=seeds,penalty?:Penalty)=>{
   const q50=all(boss,'q50',sample),q25=all(boss,'q25',sample);
   const noTonic=measure(boss,'q50',0,sample).wins;
   const lower=Math.max(...(['lower50','lower60'] as const).flatMap(k=>[0,1,2,3].map(i=>measure(boss,k,i,sample,penalty).wins)));
   return {q50:best(q50),q25:best(q25),noTonic,lower,bare:measure(boss,'bare',0,sample).wins,tonics:q50.map(x=>x.wins),seconds:c.prefix==='fallen'?q50[1].seconds:Math.max(...q50.map(x=>x.seconds))};
  };
  const penalty=c.profile==='launch'&&c.prefix!=='fallen'?PENALTIES[c.prefix==='frost-wyrm'?2:1]:undefined;
  const original=report(c.boss,seeds,penalty);
  const baselineHoldout=report(c.boss,holdoutSeeds,penalty);
  console.log('BOSS_CALIBRATION_BASELINE '+JSON.stringify({profile:c.profile,level:c.level,boss:c.boss.id,class:id,...original,holdout:baselineHoldout,slots:Object.keys(states.q50.character!.equipment).length}));
  if(c.profile!=='launch')continue;
  const confirmation=report(c.boss,confirmationSeeds,penalty);
  console.log('BOSS_CALIBRATION_CONFIRMATION '+JSON.stringify({boss:c.boss.id,class:id,level:c.level,report:confirmation}));
  if(c.prefix!=='fallen')console.log('BOSS_GEAR_GAP_PROBE '+JSON.stringify({boss:c.boss.id,class:id,level:c.level,policies:PENALTIES.map(p=>({p,reference:report(c.boss,seeds,p).lower,screen:report(c.boss,holdoutSeeds,p).lower,confirmation:report(c.boss,confirmationSeeds,p).lower}))}));
  const meets=(m:ReturnType<typeof report>)=>m.q50>=9&&m.q50<=11&&m.q25>=6&&m.q25<=8&&m.lower===0&&m.seconds>=28&&m.seconds<=45&&m.noTonic<=m.q50&&(c.prefix==='fallen'?m.tonics[1]>=9&&m.tonics.every(x=>x>=m.noTonic)&&(id!=='DAWNKEEPER'||m.tonics.every(x=>x>=10)):m.bare<=5&&m.bare<=m.q50-5);
  if(meets(original)&&meets(baselineHoldout)&&meets(confirmation)){console.log('BOSS_CALIBRATION_KEEP '+JSON.stringify({boss:c.boss.id,class:id,level:c.level}));continue;}
  const p0=c.boss.pressure[id],r0=c.boss.resilience[id];
  const candidates:{pressure:number;resilience:number;report:ReturnType<typeof report>;holdout:ReturnType<typeof report>;distance:number;penalty?:Penalty}[]=[];
  // Search a finer neighborhood around measured near-misses rather than
  // forcing the next class onto the coarse global grid.
  const near:Record<string,readonly [number,number]>={
   'BOSS_002:IRONWARDEN':[4.42,1.3],'BOSS_002:DREADGUARD':[3.7088,1.428],'BOSS_002:HEXWEAVER':[.6438,1.89],
   'BOSS_003:DREADGUARD':[3.895,.612],'BOSS_003:DAWNKEEPER':[2.745,.861],'BOSS_003:STONECALLER':[1.6625,.82],
  };
  const key=c.boss.id+':'+id;
  const center=near[key]??[p0,r0];
  const extra:Record<string,readonly (readonly [number,number])[]>={
   'FALLEN_KNIGHT:STONECALLER':[[2,1.107],[1.68,1.2915]],
   'BOSS_002:IRONWARDEN':[[4.8,1.17],[4.05,1.4]],
   'BOSS_002:DREADGUARD':[[4.0,1.37],[3.4,1.62],[4.2,1.22]],
   'BOSS_002:HEXWEAVER':[[.70,1.78],[.60,2.1],[.55,2.3]],
   'BOSS_003:DREADGUARD':[[3.5,.65],[4.25,.57],[3.1,.75]],
   'BOSS_003:STONECALLER':[[1.8,.77],[1.5,.92],[1.95,.72]],
  };
  const centers=[center,...(extra[key]??[])];
  const factors=[.85,.875,.9,.925,.95,.965,.98,.99,1,1.01,1.02,1.035,1.05,1.075,1.10,1.15];
  const seen=new Set<string>();
  // Bounded encounter-local search; never change the class kit or shared hunt stats.
  for(const [centerP,centerR] of centers)for(const p of factors){
   for(const r of factors){
    const pressure=Number((centerP*p).toFixed(4)),resilience=Number((centerR*r).toFixed(4));
    const pair=pressure+':'+resilience;if(seen.has(pair))continue;seen.add(pair);
    const boss={...c.boss,pressure:{...c.boss.pressure,[id]:pressure},resilience:{...c.boss.resilience,[id]:resilience}};
    const q50=all(boss,'q50'),w=best(q50);
    if(w<9||w>11||c.prefix==='fallen'&&q50[1].wins<9)continue;
    const q25=best(all(boss,'q25'));if(q25<6||q25>8)continue;
    const m=report(boss,seeds,penalty);
    if(!meets(m))continue;
    const holdout=report(boss,holdoutSeeds,penalty);
    candidates.push({pressure,resilience,report:m,holdout,penalty,distance:Math.abs(pressure/p0-1)+Math.abs(resilience/r0-1)+.05*Math.abs(m.q50-10)+.05*Math.abs(m.q25-7)});
   }
  }
  candidates.sort((a,b)=>a.distance-b.distance);
  const screened=candidates.filter(x=>meets(x.holdout));
  const confirmed=screened.map(x=>({...x,confirmation:report({...c.boss,pressure:{...c.boss.pressure,[id]:x.pressure},resilience:{...c.boss.resilience,[id]:x.resilience}},confirmationSeeds,x.penalty)}));
  const passing=confirmed.filter(x=>meets(x.confirmation));
  console.log('BOSS_CALIBRATION_CANDIDATES '+JSON.stringify({profile:c.profile,level:c.level,boss:c.boss.id,class:id,original:{pressure:p0,resilience:r0},evaluated:seen.size,count:candidates.length,holdoutPass:screened.length,confirmationPass:passing.length,top:candidates.slice(0,3),validated:passing.slice(0,5),nearConfirmation:confirmed.slice(0,3)}));
 }
}
