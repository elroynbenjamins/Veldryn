/**
 * 2.3 family objective sidecar for the real V90/V92 combat trace.
 * Uses resolved engine events, not timers pretending to be damage or casts.
 * Deliberately separate from canonical victory, tier progression and payout.
 * Objective thresholds inherit V8; the V90-specific weights are provisional.
 */
import type {CombatInput,CombatResult} from '../combat/types';
import type {WeeklyPartyFamily} from './weekly-party-events-v2';
import {partyEventFamilyDesignV8,type PartyEventV8Metric} from './weekly-party-distinct-finales-v8';

export const PARTY_FAMILY_OBJECTIVE_23_VERSION='party-family-objective-23-review' as const;
export interface PartyObjectiveRoute23 {
 readonly variation:string;
 readonly stage2Choice:string;
 readonly stage3Choice:string;
}
export interface PartyObjectiveReview23{
 readonly version:typeof PARTY_FAMILY_OBJECTIVE_23_VERSION;
 readonly metric:PartyEventV8Metric;
 readonly label:string;
 readonly threshold:number;
 readonly higherIsBetter:boolean;
 readonly start:number;
 readonly value:number;
 readonly minimum:number;
 readonly maximum:number;
 readonly objectiveMet:boolean;
 readonly bossVictory:boolean;
 readonly combinedClear:boolean;
 readonly points:readonly {atMs:number;value:number}[];
 readonly counts:{
  readonly primaryCasts:number;readonly secondaryCasts:number;
  readonly interrupts:number;readonly phases:number;readonly landedHits:number;
  readonly bossDamage:number;readonly partyDamageTaken:number;
  readonly healing:number;readonly shielding:number;
  readonly bossShieldsCreated:number;readonly bossShieldAbsorbed:number;
  readonly bossPeriodicDamage:number;
 };
 readonly affectsRewards:false;
}
const kits:Readonly<Record<WeeklyPartyFamily,readonly [string,string,string,string]>>={
 broken_caravan:['PE_V90_RALLY_CLEAVE','PE_V90_REINFORCED_SWING','PE_V90_CARAVAN_FORMATION','PE_V90_CARAVAN_LAST_STAND'],
 nightfall_hunt:['PE_V90_RENDING_HOWL','PE_V90_HUNTER_LUNGE','PE_V90_NIGHTFALL_SHROUD','PE_V90_NIGHTFALL_LAST_HUNT'],
 broken_wards:['PE_V90_RUNE_STORM','PE_V90_STONE_HEART','PE_V90_WARD_IGNITION','PE_V90_WARD_FRACTURE'],
 lost_reliquary:['PE_V90_SHADOW_ECHO','PE_V90_MIRROR_VEIL','PE_V90_RELIQUARY_REFLECTION','PE_V90_RELIQUARY_FRACTURED_MIRROR'],
};
const round=(n:number)=>Math.round(n*100)/100;
const bounded=(n:number)=>round(Math.max(0,Math.min(100,n)));
function fail(reason:string):never{throw Error('party_objective_23_'+reason);}
export function derivePartyFamilyObjective23(family:WeeklyPartyFamily,route:PartyObjectiveRoute23,
 combat:CombatInput,result:CombatResult,qaEnabled=false):PartyObjectiveReview23{
 if(!qaEnabled||process.env.NODE_ENV==='production')fail('unreleased');
 const design=partyEventFamilyDesignV8(family),kit=kits[family],boss=combat.enemies[0];
 const variant=Object.prototype.hasOwnProperty.call(design.variations,route.variation)?design.variations[route.variation]:null;
 const choice2=design.stage2.findIndex(c=>c.id===route.stage2Choice);
 const choice3=design.stage3.findIndex(c=>c.id===route.stage3Choice);
 if(!variant||choice2<0||choice3<0||!boss||combat.enemies.length!==1||
  boss.id!=='PARTY_EVENT_BOSS'||!boss.tags?.includes('party-event:boss-traits:v90')||
  boss.abilities.map(a=>a.id).join('|')!==kit.slice(0,2).join('|')||
  boss.phases?.map(p=>p.id).join('|')!==kit.slice(2).join('|')||
  combat.players.length<2||combat.players.length>4||
  result.players.length!==combat.players.length||
  result.players.some((p,i)=>p.definition.id!==combat.players[i].id)||
  result.enemies.length!==1||result.enemies[0].definition.id!==boss.id||
  !Number.isSafeInteger(result.durationMs)||result.durationMs<0||result.durationMs>90000)
  fail('scope_mismatch');
 const maxByActor=new Map(combat.players.map(p=>[p.id,p.stats.maxHp]));
 const teamHp=combat.players.reduce((n,p)=>n+p.stats.maxHp,0),bossHp=boss.stats.maxHp;
 if(maxByActor.size!==combat.players.length||!Number.isFinite(teamHp)||teamHp<=0||
  !Number.isFinite(bossHp)||bossHp<=0||[...maxByActor.values()].some(h=>!Number.isFinite(h)||h<=0))fail('invalid_health_budget');
 const safe2=choice2===0,safe3=choice3===0;
 const counts={primaryCasts:0,secondaryCasts:0,interrupts:0,phases:0,landedHits:0,
  bossDamage:0,partyDamageTaken:0,healing:0,shielding:0,bossShieldsCreated:0,bossShieldAbsorbed:0,bossPeriodicDamage:0};
 const phaseIds=new Set<string>();
 const start=family==='nightfall_hunt'||family==='lost_reliquary'?0:100;
 // Cumulative capped support contributions cannot be farmed indefinitely.
 // Safety votes mitigate specific objective hazards, not damage a second time.
 function value(){
  const c=counts,pressure=variant!.pressure;
  switch(family){
   case 'broken_caravan':
    return bounded(100-pressure*(c.primaryCasts*(safe2?9:14)+c.secondaryCasts*(safe3?5:9)+c.partyDamageTaken/teamHp*25)
     +Math.min(12,c.healing/teamHp*22)+Math.min(12,c.shielding/teamHp*22)+Math.min(20,c.interrupts*4));
   case 'nightfall_hunt':
    return bounded(c.bossDamage/bossHp*55+Math.min(30,c.landedHits*(safe2?1:.8))+
     c.phases*(safe3?8:11)+Math.min(24,c.interrupts*8)-
     pressure*(c.primaryCasts*(safe3?5:9)+c.secondaryCasts*3+c.bossPeriodicDamage/teamHp*20));
   case 'broken_wards':
    return bounded(100-pressure*(c.primaryCasts*(safe2?8:12)+c.secondaryCasts*(safe3?10:15)
     +c.bossPeriodicDamage/teamHp*40+Math.max(0,c.bossShieldsCreated-c.bossShieldAbsorbed)/bossHp*35)
     +Math.min(14,c.shielding/teamHp*26)+Math.min(8,c.healing/teamHp*12)+Math.min(24,c.interrupts*6));
   case 'lost_reliquary':
    return bounded(pressure*(c.primaryCasts*(safe2?10:15)+c.secondaryCasts*(safe3?6:10)
     +c.bossPeriodicDamage/teamHp*100+c.bossDamage/bossHp*(safe3?9:26)+c.phases*(safe3?3:6))
     -Math.min(24,c.interrupts*8)-Math.min(12,c.healing/teamHp*24));
   default:return fail('unknown_family');
  }
 }
 let minimum=start,maximum=start,previousAt=-1,casting:string|null=null;
 const points:{atMs:number;value:number}[]=[{atMs:0,value:start}];
 // Preserve exact time ordering while bounding mobile payload size. Sample
 // at one second boundaries, plus the exact final result. No interpolated
 // damage; a point always reflects only resolved events up to that time.
 let nextSample=1000;
 function sample(atMs:number){
  const v=value();
  if(points[points.length-1].atMs===atMs)points[points.length-1]={atMs,value:v};
  else points.push({atMs,value:v});
 }
 for(const e of result.events){
  if(!Number.isSafeInteger(e.atMs)||e.atMs<previousAt||e.atMs<0||e.atMs>result.durationMs||
   (e.amount!==undefined&&(!Number.isFinite(e.amount)||e.amount<0))||
   (e.absorbed!==undefined&&(!Number.isFinite(e.absorbed)||e.absorbed<0)))fail('invalid_timeline');
  // If a sample timestamp equals a new event's timestamp, consume ALL
  // events at that timestamp before emitting it.
  while(nextSample<e.atMs){sample(nextSample);nextSample+=1000;}
  previousAt=e.atMs;
  const id=e.abilityId??'',actor=e.actorId??'',target=e.targetId??'';
  const playerSource=maxByActor.has(actor),playerTarget=maxByActor.has(target);
  const a=e.amount??0;
  if(actor===boss.id&&e.type==='cast_start'&&(id===kit[0]||id===kit[1]))casting=id;
  if(actor===boss.id&&e.type==='cast_complete'&&id===casting){
   if(id===kit[0])counts.primaryCasts++;
   if(id===kit[1])counts.secondaryCasts++;
   casting=null;
  }
  if(e.type==='interrupt'&&playerSource&&target===boss.id&&casting!==null&&e.interruptedAbilityId===casting){
   counts.interrupts++;casting=null;
  }
  if(e.type==='phase'&&actor===boss.id&&(id===kit[2]||id===kit[3])&&!phaseIds.has(id)){
   phaseIds.add(id);counts.phases++;
  }
  if(e.type==='damage'||e.type==='dot_tick'){
   if(playerSource&&target===boss.id){
    counts.bossDamage+=Math.min(bossHp,a);
    counts.bossShieldAbsorbed+=Math.min(bossHp,e.absorbed??0);
    if(e.type==='damage'&&a+(e.absorbed??0)>0)counts.landedHits++;
   }
   if(actor===boss.id&&playerTarget){
    const dealt=Math.min(maxByActor.get(target)!,a);
    counts.partyDamageTaken+=dealt;
    if(e.type==='dot_tick')counts.bossPeriodicDamage+=dealt;
   }
  }
  if(e.type==='heal'&&playerSource&&playerTarget)counts.healing+=Math.min(maxByActor.get(target)!,a);
  if(e.type==='shield'&&playerSource&&playerTarget)counts.shielding+=Math.min(maxByActor.get(target)!,a);
  if(e.type==='shield'&&actor===boss.id&&target===boss.id)counts.bossShieldsCreated+=Math.min(bossHp,a);
  const current=value();minimum=Math.min(minimum,current);maximum=Math.max(maximum,current);
  // Maintain t=0 sample if instant actions resolved at the opening tick.
  if(e.atMs===0)sample(0);
 }
 while(nextSample<result.durationMs){sample(nextSample);nextSample+=1000;}
 sample(result.durationMs);
 const final=value(),met=design.higherIsBetter?final>=design.successAt:final<=design.successAt;
 return {version:PARTY_FAMILY_OBJECTIVE_23_VERSION,metric:design.metric,label:design.label,
  threshold:design.successAt,higherIsBetter:design.higherIsBetter,start,value:final,
  minimum,maximum,objectiveMet:met,bossVictory:result.victory,combinedClear:result.victory&&met,
  points,counts,affectsRewards:false};
}
