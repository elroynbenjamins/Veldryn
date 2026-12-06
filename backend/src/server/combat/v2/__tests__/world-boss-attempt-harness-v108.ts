/**
 * Hidden QA harness: one complete World Boss attempt as the season runtime
 * consumes it — the Combat 2.0 fight of the full party, the matched fights of
 * every smaller subset (credit floor), and a compact replay of the real event
 * log for the fight screen. Synthetic ten-slot characters only.
 */
import type {CombatEvent} from '../../types';
import type {ClassIdV2} from '../build-contract';
import type {WorldBossFightResultV108} from '../world-boss-season-v108';
import type {WorldBossRoleV108} from '../world-boss-balance-v108';
import {fightWorldBossV108,type HarnessFightInputV108,type HarnessFightV108,type HarnessMemberV108} from './world-boss-fight-harness-v108';

/** Rounds are a presentation grouping of engine time; the replay never shows them. */
export const WORLD_BOSS_REPLAY_ROUND_MS_V108=6_000 as const;
const HERO_NAMES:Readonly<Partial<Record<ClassIdV2,string>>>={IRONWARDEN:'Aldric',WAYFINDER:'Sera',STONECALLER:'Ilsa',RAVAGER:'Brannoc',HEXWEAVER:'Vex'};
export interface ReplayEventV108{round:number;type:string;abilityId:string;actorId?:string;targetId?:string;amount?:number;absorbed?:number;detail?:string;}
export interface ReplayExportV108{
 bossId:string;phase:'armored'|'exposed'|'enraged';tonicItemId:null;
 party:{characterId:string;name:string;classId:string;maxHp:number}[];
 events:ReplayEventV108[];
 ledger:{characterId:string;role:string;bossHpDamage:number;effectiveHealing:number;shieldConsumed:number;tankProtection:number;
  cleansePrevented:number;interrupts:number;survived:boolean}[];
}
const round2=(n:number)=>Math.round(n);
const ability=(id:string|undefined)=>(id??'BASIC').replace(/^WB2_/,'').replace(/:v2:\d+$/,'').replace(/^[A-Z]{2}_/,'');

/** Group the engine's event stream into fight-screen beats without inventing a number. */
export function exportWorldBossReplayV108(fight:HarnessFightV108,members:readonly HarnessMemberV108[],bossId:string,
 phase:'armored'|'exposed'|'enraged'):ReplayExportV108{
 const combat=fight.review.combat,bossActor=combat.enemies[0].definition.id,bossKey=bossId.toUpperCase();
 const roundOf=(atMs:number)=>Math.floor(Math.min(atMs,combat.durationMs-1)/WORLD_BOSS_REPLAY_ROUND_MS_V108)+1;
 // Short, stable replay identities keep the recorded fixture small.
 const heroId=new Map(combat.players.map((p,i)=>[p.definition.id,'hero_'+(i+1)]));
 const actor=(id:string|undefined)=>id===bossActor?bossKey:id===undefined?undefined:heroId.get(id)??id;
 type Row=ReplayEventV108&{order:number};
 const rows:Row[]=[];
 const grouped=new Map<string,Row>();
 const add=(key:string,e:CombatEvent,type:string,abilityId:string,amount:number,absorbed=0,detail?:string)=>{
  const round=roundOf(e.atMs),k=round+'|'+key;
  const old=grouped.get(k);
  if(old){old.amount=(old.amount??0)+amount;old.absorbed=(old.absorbed??0)+absorbed;if(detail)old.detail=detail;return;}
  const row:Row={round,type,abilityId,actorId:actor(e.actorId),targetId:actor(e.targetId),amount,absorbed,order:rows.length};
  if(detail)row.detail=detail;
  grouped.set(k,row);rows.push(row);
 };
 const single=(e:CombatEvent,type:string,abilityId:string,extra:Partial<ReplayEventV108>={})=>
  rows.push({round:roundOf(e.atMs),type,abilityId,actorId:actor(e.actorId),targetId:actor(e.targetId),order:rows.length,...extra});
 const statusSeen=new Set<string>(),telegraphed=new Set<string>();
 // A boss cast that will land on two or more characters is announced once per round.
 const castTargets=new Map<string,Set<string>>();
 for(const e of combat.events)if(e.type==='damage'&&e.actorId===bossActor&&e.abilityId&&e.abilityId!=='BASIC'&&e.targetId){
  const k=roundOf(e.atMs)+'|'+e.abilityId;
  castTargets.set(k,(castTargets.get(k)??new Set()).add(e.targetId));
 }
 const broken=fight.review.guardReview?.trace.filter(t=>t.broken)??[];
 let nextBreak=0;
 for(const e of combat.events){
  while(nextBreak<broken.length&&broken[nextBreak].atMs<=e.atMs){
   const b=broken[nextBreak++];
   rows.push({round:roundOf(b.atMs),type:'guard_break',abilityId:ability(b.abilityId),actorId:actor(b.actorId),
    amount:round2(fight.scope.preparation?.guardMax??0),order:rows.length});
  }
  const fromBoss=e.actorId===bossActor,name=ability(e.abilityId);
  if(e.type==='cast_start'&&fromBoss&&e.abilityId!=='BASIC'){
   const k=roundOf(e.atMs)+'|'+e.abilityId,targets=castTargets.get(k);
   if(targets&&targets.size>=2&&!telegraphed.has(k)){telegraphed.add(k);single(e,'telegraph',name,{targetId:undefined,detail:[...targets].map(actor).join(',')});}
  }else if(e.type==='damage'&&fromBoss)add('boss|'+e.abilityId+'|'+e.targetId,e,'strike',name,e.amount??0,e.absorbed??0);
  else if(e.type==='dot_tick'&&fromBoss)add('dot|'+e.targetId,e,'status_tick',name,e.amount??0,e.absorbed??0);
  else if(e.type==='status_apply'&&fromBoss&&e.statusKind!=='buff'){
   const k=e.abilityId+'|'+e.targetId;
   if(!statusSeen.has(k)){statusSeen.add(k);single(e,'status_apply',name,{amount:0});}
  }else if(e.type==='damage'&&!fromBoss)add('hit|'+e.actorId,e,'strike',name,e.amount??0,0,e.critical?'crit':undefined);
  else if(e.type==='miss'&&!fromBoss)add('miss|'+e.actorId,e,'miss',name,0);
  else if((e.type==='heal'||e.type==='hot_tick')&&!fromBoss)add('heal|'+e.actorId+'|'+e.targetId,e,'heal',name,e.amount??0);
  else if(e.type==='shield'&&!fromBoss)add('shield|'+e.actorId,e,'shield',name,e.amount??0);
  else if(e.type==='interrupt'&&!fromBoss)single(e,'interrupt',name,{detail:ability(e.interruptedAbilityId)});
  else if(e.type==='down'||e.type==='death')rows.push({round:roundOf(e.atMs),type:'down',abilityId:name,targetId:actor(e.targetId),order:rows.length});
 }
 const wiped=combat.players.every(p=>!p.alive);
 rows.push({round:roundOf(combat.durationMs),type:'battle_end',abilityId:'BATTLE_END',detail:wiped?'wiped':'timeout',order:rows.length});
 const events=rows.sort((a,b)=>a.round-b.round||a.order-b.order).map(({order:_order,...e})=>{
  if(e.amount!==undefined){if(e.amount>0||e.type==='strike')e.amount=round2(e.amount);else delete e.amount;}
  if(e.actorId===undefined)delete e.actorId;
  if(e.targetId===undefined)delete e.targetId;
  if(e.absorbed!==undefined){if(e.absorbed>0)e.absorbed=round2(e.absorbed);else delete e.absorbed;}
  return e;
 });
 const totalDamage=fight.perCharacter.reduce((n,p)=>n+p.damageDone,0)||1;
 const protection=new Map((fight.review.protection?.characters??[]).map(c=>[c.actorId,c]));
 const interrupts=(id:string)=>combat.events.filter(e=>e.type==='interrupt'&&e.actorId===id).length;
 return {bossId,phase,tonicItemId:null,
  party:combat.players.map((p,i)=>({characterId:heroId.get(p.definition.id)!,name:HERO_NAMES[members[i].classId]??p.definition.name,
   classId:members[i].classId,maxHp:round2(p.definition.stats.maxHp)})),
  events,
  ledger:fight.perCharacter.map(p=>({characterId:heroId.get(p.actorId)!,role:p.role,bossHpDamage:round2(fight.localBossHpLoss*p.damageDone/totalDamage),
   effectiveHealing:round2(p.healingDone),shieldConsumed:round2(protection.get(p.actorId)?.shieldConsumed??0),
   tankProtection:p.role==='tank'?round2(p.damageTaken):0,cleansePrevented:0,interrupts:interrupts(p.actorId),survived:p.alive}))};
}

const subsets=<T>(xs:readonly T[]):T[][]=>{
 const out:T[][]=[];
 for(let mask=1;mask<(1<<xs.length)-1;mask++)out.push(xs.filter((_,i)=>mask&(1<<i)));
 return out;
};
/**
 * One attempt as the season runtime settles it. The full party fights once;
 * every smaller subset fights the same seed so that bringing an extra
 * character can never lower the account's credit.
 */
export function playWorldBossAttemptV108(input:HarnessFightInputV108):{fight:HarnessFightV108;result:WorldBossFightResultV108;replay:ReplayExportV108}{
 const fight=fightWorldBossV108(input);
 const best=Math.max(fight.localBossHpLoss,...subsets(input.members).map(members=>fightWorldBossV108({...input,members}).localBossHpLoss));
 return {fight,replay:exportWorldBossReplayV108(fight,input.members,input.bossId,input.phase),
  result:{phase:input.phase,roles:fight.roles as WorldBossRoleV108[],localBossHpLoss:fight.localBossHpLoss,
   matchedSubsetMaximum:best,survivors:fight.survivors}};
}
