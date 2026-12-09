// Diagnostic-only calibration. Existing regression assertions remain authoritative.
import {CLASSES} from '../src/content/classes';
import {fallenKnightPlayerSnapshot,fallenKnightTonic,sandTyrantPlayerSnapshot,frostWyrmPlayerSnapshot} from '../src/core/game';
import {fallenKnightEncounter,SAND_TYRANT_ENCOUNTER,FROST_WYRM_ENCOUNTER,simulateStoryBossBattle,type StoryBossEncounter} from '../src/core/story-boss';
import {REGIONAL_COMBAT_FIXTURES,regionalCombatFixture} from '../src/core/regional-combat-fixtures';
import type {GameState,ClassId} from '../src/core/types';
import {eq2Outfit,wearCommon,withSunscarKit,withFrostmarchKit} from './eq2-boss-fixtures';

const NOW=Date.UTC(2026,10,3,12,0,0),N=48;
const cases=[
 {region:'KINGS_ROAD',level:25,tier:2,boss:fallenKnightEncounter(),prefix:'fallen',tonics:['VIGOR_TONIC','WARD_TONIC','HARMONY_TONIC'],kit:(s:GameState)=>s,snapshot:fallenKnightPlayerSnapshot},
 {region:'MIRAGE_BASIN',level:45,tier:4,boss:SAND_TYRANT_ENCOUNTER,prefix:'sand-tyrant',tonics:['GREATER_VIGOR_TONIC','GREATER_WARD_TONIC','GREATER_HARMONY_TONIC'],kit:withSunscarKit,snapshot:sandTyrantPlayerSnapshot},
 {region:'WYRMSPINE',level:70,tier:5,boss:FROST_WYRM_ENCOUNTER,prefix:'frost-wyrm',tonics:['OATH_VIGOR_TONIC','OATH_WARD_TONIC','OATH_HARMONY_TONIC'],kit:withFrostmarchKit,snapshot:frostWyrmPlayerSnapshot},
];
for(const c of cases){
 for(const cls of CLASSES){
  const id=cls.id,base=regionalCombatFixture(REGIONAL_COMBAT_FIXTURES.find(r=>r.regionId===c.region)!,'prepared',id);
  const wear=(tier:number,q:number)=>wearCommon(base,eq2Outfit(id,cls.role,tier,c.level),q,c.level);
  const carry=(s:GameState)=>({...s,inventory:{...s.inventory,stacks:[...s.inventory.stacks,...c.tonics.map(itemId=>({itemId,quantity:1}))]}}) as GameState;
  const states={q50:c.kit(wear(c.tier,50)),q25:c.kit(wear(c.tier,25)),lower50:c.kit(wear(c.tier-1,50)),lower60:c.kit(wear(c.tier-1,60)),bare:wear(c.tier,50)};
  const snapshots=Object.fromEntries(Object.entries(states).map(([k,s])=>[k,[undefined,...c.tonics].map(t=>c.snapshot(carry(s),fallenKnightTonic(carry(s),t)))]));
  const seeds=Array.from({length:N},(_,i)=>c.prefix==='fallen'?states.q50.character!.id+':FALLEN_KNIGHT_STORY:'+(NOW+(i+1)*61003):c.prefix+':'+id+':'+(i+1));
  const measure=(boss:StoryBossEncounter,key:keyof typeof states,index:number)=>{
   let wins=0,duration=0;
   for(const seed of seeds){const b=simulateStoryBossBattle(boss,snapshots[key][index],seed,'story');wins+=Number(b.won);duration+=b.durationMs;}
   return {wins:wins*12/N,seconds:duration/N/1000};
  };
  const all=(boss:StoryBossEncounter,key:keyof typeof states)=>[1,2,3].map(i=>measure(boss,key,i));
  const best=(rows:{wins:number}[])=>Math.max(...rows.map(x=>x.wins));
  const report=(boss:StoryBossEncounter)=>{
   const q50=all(boss,'q50'),q25=all(boss,'q25');
   const noTonic=measure(boss,'q50',0).wins;
   const lower=Math.max(...(['lower50','lower60'] as const).flatMap(k=>[0,1,2,3].map(i=>measure(boss,k,i).wins)));
   return {q50:best(q50),q25:best(q25),noTonic,lower,bare:measure(boss,'bare',0).wins,tonics:q50.map(x=>x.wins),seconds:c.prefix==='fallen'?q50[1].seconds:Math.max(...q50.map(x=>x.seconds))};
  };
  const original=report(c.boss);
  console.log('BOSS_CALIBRATION_BASELINE '+JSON.stringify({boss:c.boss.id,class:id,...original}));
  if(id!=='DREADGUARD')continue;
  const p0=c.boss.pressure[id],r0=c.boss.resilience[id];
  const candidates:{pressure:number;resilience:number;report:ReturnType<typeof report>;distance:number}[]=[];
  // Bounded encounter-local search; never change the class kit or shared hunt stats.
  for(const p of [.9,.95,1,1.025,1.05,1.075,1.1,1.15,1.2,1.25,1.3]){
   for(const r of [.9,.95,1,1.025,1.05,1.075,1.1,1.15,1.2,1.25,1.3]){
    const pressure=Number((p0*p).toFixed(4)),resilience=Number((r0*r).toFixed(4));
    const boss={...c.boss,pressure:{...c.boss.pressure,[id]:pressure},resilience:{...c.boss.resilience,[id]:resilience}};
    const q50=all(boss,'q50'),w=best(q50);
    if(w<9||w>11||c.prefix==='fallen'&&q50[1].wins<9)continue;
    const q25=best(all(boss,'q25'));if(q25<6||q25>8)continue;
    const m=report(boss);
    if(m.lower!==0||m.seconds<28||m.seconds>45||m.noTonic>m.q50)continue;
    if(c.prefix==='fallen'&&m.tonics.some(x=>x<m.noTonic))continue;
    if(c.prefix!=='fallen'&&(m.bare>5||m.bare>m.q50-5))continue;
    candidates.push({pressure,resilience,report:m,distance:Math.abs(p-1)+Math.abs(r-1)+.03*Math.abs(m.q50-10)+.03*Math.abs(m.q25-7)});
   }
  }
  candidates.sort((a,b)=>a.distance-b.distance);
  console.log('BOSS_CALIBRATION_CANDIDATES '+JSON.stringify({boss:c.boss.id,class:id,original:{pressure:p0,resilience:r0},count:candidates.length,top:candidates.slice(0,8)}));
 }
}
