/**
 * Party Events — the finale as something to watch.
 *
 * The finale is one continuous fight up the tiers, so every tier fought is kept: the tiers the
 * party cleared in a few beats each, the last one (where it fell, or the twelfth) in full.
 *
 * Turns the authoritative combat log of one finale tier into a short list of beats the app can
 * play back: the boss's named casts and phases, interrupts, members going down, and the party's
 * damage in five-second strikes with the boss's health after each. It only reads the log the
 * resolver already produced; it never simulates, and nothing in it feeds rewards or rankings.
 */
import type {CombatEvent} from '../combat/types';
import type {PartyFormationReplayV1} from './weekly-party-formation-replay-v1';

export const PARTY_FINALE_REPLAY_VERSION='party-finale-replay-v1' as const;
/** Beats kept for the last tier fought, and for each tier before it. */
export const PARTY_FINALE_REPLAY_MAX_BEATS=36;
export const PARTY_FINALE_REPLAY_EARLY_BEATS=8;
const STRIKE_WINDOW_MS=5000;

export type PartyFinaleReplayBeatKind='strike'|'boss_cast'|'boss_shield'|'phase'|'interrupt'|'down';
export interface PartyFinaleReplayBeat {
  /** Milliseconds into the tier. */
  t:number;
  k:PartyFinaleReplayBeatKind;
  /** Boss health left after this beat, in thousandths of its maximum. */
  hp:number;
  /** Ability or phase id (boss_cast, phase, interrupt: the cast that was stopped). */
  a?:string;
  /** Account id of the member: the top damage dealer of a strike, the interrupter, the one who went down. */
  by?:string;
  /** boss_cast only: the account id of the member it was aimed at. Absent when it hits the whole party. */
  to?:string;
  /** Damage of a strike, or the size of a boss shield. */
  n?:number;
  /** strike only: the damage each member dealt in it, in the order of the tier's party. */
  s?:number[];
  /** Health of each member after this beat, in thousandths, in the order of the tier's party. */
  p:number[];
}
export interface PartyFinaleReplayMember {
  /** Account id. */ by:string;
  /** Combat class, for the portrait. */ c?:string;
  companionId?:string;
  maxHp:number;
}
export interface PartyFinaleReplayTier {
  tier:number;
  cleared:boolean;
  reason:'victory'|'wipe'|'timeout';
  durationMs:number;
  /** The clock this tier was fought against. */
  clockMs:number;
  bossMaxHp:number;
  party:PartyFinaleReplayMember[];
  beats:PartyFinaleReplayBeat[];
  /** Optional B-only exact multi-enemy replay; old stored tiers omit it. */
  formation?:PartyFormationReplayV1;
}

export function buildPartyFinaleReplayTier(input:{
  tier:number;cleared:boolean;reason:'victory'|'wipe'|'timeout';durationMs:number;clockMs:number;
  bossId:string;bossMaxHp:number;
  /** characterId -> accountId for every party member. */
  members:ReadonlyMap<string,string>;
  /** The party as it entered the fight, in a stable order. */
  party:readonly {characterId:string;accountId:string;classId?:string;companionId?:string;maxHp:number}[];
  /** Boss abilities that hit the whole party rather than one member. */
  partyWideAbilityIds?:ReadonlySet<string>;
  /** How many beats to keep. */
  maxBeats?:number;
  events:readonly CombatEvent[];
}):PartyFinaleReplayTier {
  const maxHp=Math.max(1,input.bossMaxHp);
  let dealt=0;
  const hp=()=>Math.max(0,Math.min(1000,Math.round((1-dealt/maxHp)*1000)));
  // Member health follows the log: hits and ticks take it, heals give it back, a down empties it.
  const health=new Map(input.party.map(member=>[member.characterId,Math.max(1,member.maxHp)] as const));
  const maxHealth=new Map(health);
  const change=(id:string|undefined,delta:number)=>{
    if(!id||!health.has(id))return;
    health.set(id,Math.max(0,Math.min(maxHealth.get(id)!,health.get(id)!+delta)));
  };
  const party=()=>input.party.map(member=>Math.round(health.get(member.characterId)!/maxHealth.get(member.characterId)!*1000));
  const made:Omit<PartyFinaleReplayBeat,'p'>[]=[];
  const beats={push:(beat:Omit<PartyFinaleReplayBeat,'p'>)=>{made.push({...beat,p:party()} as PartyFinaleReplayBeat);}};
  let windowEnd=STRIKE_WINDOW_MS,windowDamage=0;
  const windowBy=new Map<string,number>();
  const flush=(atMs:number)=>{
    if(windowDamage>0){
      const top=[...windowBy.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0];
      beats.push({t:Math.round(atMs),k:'strike',hp:hp(),n:Math.round(windowDamage),...(top?{by:top[0]}:{}),
        s:input.party.map(member=>Math.round(windowBy.get(member.accountId)??0))});
    }
    windowDamage=0;windowBy.clear();
  };
  for(const event of input.events){
    while(event.atMs>=windowEnd){flush(windowEnd);windowEnd+=STRIKE_WINDOW_MS;}
    const actor=event.actorId?input.members.get(event.actorId):undefined;
    const target=event.targetId?input.members.get(event.targetId):undefined;
    if((event.type==='damage'||event.type==='dot_tick')&&event.amount&&event.amount>0)change(event.targetId,-event.amount);
    if((event.type==='heal'||event.type==='hot_tick')&&event.amount&&event.amount>0)change(event.targetId,event.amount);
    if(event.type==='down'&&event.targetId&&health.has(event.targetId))health.set(event.targetId,0);
    if((event.type==='damage'||event.type==='dot_tick')&&event.targetId===input.bossId&&event.amount&&event.amount>0){
      dealt+=event.amount;windowDamage+=event.amount;
      if(actor)windowBy.set(actor,(windowBy.get(actor)??0)+event.amount);
    }else if(event.type==='cast_complete'&&event.actorId===input.bossId&&event.abilityId){
      beats.push({t:Math.round(event.atMs),k:'boss_cast',hp:hp(),a:event.abilityId,
        ...(target&&!input.partyWideAbilityIds?.has(event.abilityId)?{to:target}:{})});
    }else if(event.type==='shield'&&event.actorId===input.bossId&&event.targetId===input.bossId&&event.amount&&event.amount>0){
      beats.push({t:Math.round(event.atMs),k:'boss_shield',hp:hp(),n:Math.round(event.amount)});
    }else if(event.type==='phase'&&event.actorId===input.bossId&&event.abilityId){
      beats.push({t:Math.round(event.atMs),k:'phase',hp:hp(),a:event.abilityId});
    }else if(event.type==='interrupt'&&actor){
      beats.push({t:Math.round(event.atMs),k:'interrupt',hp:hp(),by:actor,...(event.interruptedAbilityId?{a:event.interruptedAbilityId}:{})});
    }else if(event.type==='down'&&target){
      beats.push({t:Math.round(event.atMs),k:'down',hp:hp(),by:target});
    }
  }
  flush(Math.min(input.durationMs,windowEnd));
  // Too many beats: the last beat always stays (it carries the final health), then the moments
  // that tell the story, most important first, then strikes spread evenly. A dropped strike's
  // damage is added to the next one kept, so the numbers still add up.
  let kept=made as PartyFinaleReplayBeat[];
  const maxBeats=Math.max(3,Math.floor(input.maxBeats??PARTY_FINALE_REPLAY_MAX_BEATS));
  if(kept.length>maxBeats){
    const all=kept,last=all[all.length-1]!;
    const strikes=all.filter(beat=>beat.k==='strike'&&beat!==last);
    const story=all.filter(beat=>beat.k!=='strike'&&beat!==last);
    const strikeRoom=Math.min(strikes.length,Math.max(2,Math.ceil((maxBeats-1)/2)));
    const order:PartyFinaleReplayBeatKind[]=['down','phase','boss_cast','interrupt','boss_shield'];
    const storyKept=new Set([...story].sort((a,b)=>order.indexOf(a.k)-order.indexOf(b.k)||a.t-b.t).slice(0,Math.max(0,maxBeats-1-strikeRoom)));
    const strikeKept=new Set(Array.from({length:strikeRoom},(_,i)=>strikes[Math.min(strikes.length-1,Math.floor((i+1)*strikes.length/strikeRoom)-1)]!));
    let carried=0,shares=input.party.map(()=>0);
    kept=[];
    for(const beat of all){
      if(beat.k==='strike'){
        shares=shares.map((share,index)=>share+(beat.s?.[index]??0));
        if(beat===last||strikeKept.has(beat)){
          // The merged strike is led by whoever dealt the most across everything folded into it.
          const lead=shares.reduce((best,share,index)=>share>shares[best]!?index:best,0);
          kept.push({...beat,n:(beat.n??0)+carried,s:shares,...(shares[lead]!>0?{by:input.party[lead]!.accountId}:{})});
          carried=0;shares=input.party.map(()=>0);
        }else carried+=beat.n??0;
      }else if(beat===last||storyKept.has(beat))kept.push(beat);
    }
  }
  return {tier:input.tier,cleared:input.cleared,reason:input.reason,durationMs:Math.round(input.durationMs),
    clockMs:input.clockMs,bossMaxHp:Math.round(maxHp),
    party:input.party.map(member=>({by:member.accountId,...(member.classId?{c:member.classId}:{}),...(member.companionId?{companionId:member.companionId}:{}),maxHp:Math.round(Math.max(1,member.maxHp))})),beats:kept};
}
