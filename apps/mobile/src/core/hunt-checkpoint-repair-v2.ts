import {compactSupportCooldownsV2,compactTimedSupportStateV2,type CompactPeriodicV2,type CompactSkillProfileV2,type CompactSupportCooldownsV2,type CompactTimedSupportStateV2} from './compact-skill-runtime-v2';
import {normalizeNativeSoloDefenseCheckpointV2,type NativeSoloDefenseCheckpointV2} from './native-solo-defense-v2';
import {normalizeNativeSoloSupportCheckpointV2,type NativeSoloSupportCheckpointV2} from './native-solo-support-v2';
import {normalizeNativeSustenanceCheckpointV2,type NativeSustenanceCheckpointV2} from './native-solo-sustenance-v2';
import type {TreeRetaliationEntryV2} from './stat-tree-stat-projection-v2';
/** Load-side repair of a persisted mid-fight hunt.
 *
 * Every command settles the running hunt first, so one saved row a validator
 * refuses would lock the player out of claiming, stopping, crafting and
 * equipping alike. The validators stay strict. A checkpoint they accept is
 * returned exactly as they return it; only a refused one is repaired here.
 *
 * A repair never helps the player: unreadable benefits (shields, heals, charges)
 * are dropped and unreadable cooldowns or budgets count as just spent. */
export type HuntRepairReasonV2='support_cooldowns'|'timed_support'|'retaliation'|'gem_support'|'gem_defense'|'gem_sustenance'|'worn_gems'|'pending_tree';
let report:(reason:HuntRepairReasonV2)=>void=()=>{};
/** The server logs that a repair happened, by a fixed reason and nothing from the save. The app keeps the default: silence. */
export function reportHuntRepairsV2(sink:(reason:HuntRepairReasonV2)=>void){report=sink;}
/** Reporting must never disturb the settlement it reports about. */
export function noteHuntRepairV2(reason:HuntRepairReasonV2){try{report(reason);}catch{/* diagnostics only */}}
const accepted=<T>(reason:HuntRepairReasonV2,read:()=>T,repair:()=>T):T=>{try{return read();}catch{noteHuntRepairV2(reason);return repair();}};
const plain=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);

export function readCompactSupportCooldownsV2(profile:CompactSkillProfileV2,raw:CompactSupportCooldownsV2|undefined,atMs:number):CompactSupportCooldownsV2{
 return accepted('support_cooldowns',()=>compactSupportCooldownsV2(profile,raw,atMs),()=>{
  const rows=plain(raw)?raw:{},whole=plain(raw),out:CompactSupportCooldownsV2={};
  for(const skill of profile.support??[]){
   // A skill that left the build takes its cooldown with it. A cooldown that
   // cannot be read, or a table that cannot, restarts at the authored length.
   const ready=rows[skill.id];
   if(ready===undefined&&whole)continue;
   const known=Number.isFinite(ready)&&(ready as number)>=0&&(ready as number)<=atMs+60001?ready as number:atMs+Math.min(60000,skill.cooldownMs);
   if(known>atMs)out[skill.id]=known;
  }
  return out;
 });
}

export function readCompactTimedSupportV2(profile:CompactSkillProfileV2,raw:CompactTimedSupportStateV2|undefined,atMs:number):CompactTimedSupportStateV2{
 return accepted('timed_support',()=>compactTimedSupportStateV2(profile,raw,atMs),()=>{
  const saved=plain(raw)?raw as Partial<CompactTimedSupportStateV2>:{};
  const out:CompactTimedSupportStateV2={shields:[],hots:[]};
  // Keep a row only when the strict reader accepts it beside the rows already kept.
  const keep=(part:Partial<CompactTimedSupportStateV2>)=>{try{compactTimedSupportStateV2(profile,{...out,...part},atMs);Object.assign(out,part);}catch{/* dropped */}};
  for(const row of Array.isArray(saved.shields)?saved.shields.slice(0,24):[])if(row)keep({shields:[...out.shields,row]});
  for(const row of Array.isArray(saved.hots)?saved.hots.slice(0,64):[])if(row)keep({hots:[...out.hots,row] as CompactPeriodicV2[]});
  if(saved.resource!==undefined)keep({resource:saved.resource});
  if(saved.pendingCast!==undefined)keep({pendingCast:saved.pendingCast});
  // Once per enemy with a 5 second guard: unreadable means used, and over.
  if(saved.ironLastBastionAtMs!==undefined){keep({ironLastBastionAtMs:saved.ironLastBastionAtMs});if(out.ironLastBastionAtMs===undefined)keep({ironLastBastionAtMs:Math.max(0,atMs-5000)});}
  return compactTimedSupportStateV2(profile,out,atMs);
 });
}

/** The rolling retaliation budget of the current enemy. An unreadable history
 * counts as a budget spent right now, never as an unused one. */
export function readSoloHuntRetaliationV2(raw:unknown,startedAtMs:number,atMs:number,spentAmount:number):TreeRetaliationEntryV2[]{
 if(raw===undefined)return [];
 const rows=raw as TreeRetaliationEntryV2[];
 if(Array.isArray(rows)&&rows.length<=8&&rows.every((row,index)=>row&&Number.isFinite(row.atMs)&&Number.isFinite(row.amount)&&row.amount>0&&row.atMs>=startedAtMs-1&&row.atMs<=atMs+1&&(index===0||row.atMs>=rows[index-1].atMs)))return rows.map(row=>({...row}));
 noteHuntRepairV2('retaliation');
 return [{atMs,amount:Math.max(1,spentAmount)}];
}

export function readNativeSoloSupportCheckpointV2(raw:unknown,atMs:number):NativeSoloSupportCheckpointV2|undefined{
 return accepted('gem_support',()=>normalizeNativeSoloSupportCheckpointV2(raw,atMs),()=>({charges:[],hasteUntil:0,barriers:[],renewals:[]}));
}
export function readNativeSoloDefenseCheckpointV2(raw:unknown,atMs:number):NativeSoloDefenseCheckpointV2|undefined{
 return accepted('gem_defense',()=>normalizeNativeSoloDefenseCheckpointV2(raw,atMs),()=>({bulwarkUntil:0,armorExpiries:[],armorReady:atMs+750,lastStandUsed:true,lastStandUntil:0,retaliationUntil:0,retaliationReady:atMs+8000,healReady:atMs+10000}));
}
export function readNativeSustenanceCheckpointV2(raw:unknown,atMs:number):NativeSustenanceCheckpointV2|undefined{
 return accepted('gem_sustenance',()=>normalizeNativeSustenanceCheckpointV2(raw,atMs),()=>({readyAt:atMs+3000,barrierFraction:0}));
}

/** What a settlement writes back. A capped absence moves the hunt's clock past ticks and casts that were never replayed.
 * This engine drops them while loading; app 2.0.6 refuses the whole hunt over them, so they are not saved at all. */
export function savedTimedSupportV2(state:CompactTimedSupportStateV2,atMs:number):CompactTimedSupportStateV2{
 const late=(clock:number)=>clock<atMs-1;
 if(!state.hots.some(row=>late(row.nextAtMs))&&!(state.pendingCast&&late(state.pendingCast.completesAtMs)))return state;
 const {pendingCast,...rest}=state;
 return {...rest,hots:state.hots.filter(row=>!late(row.nextAtMs)),...(pendingCast&&!late(pendingCast.completesAtMs)?{pendingCast}:{})};
}
export function savedNativeSoloSupportV2(state:NativeSoloSupportCheckpointV2|undefined,atMs:number):NativeSoloSupportCheckpointV2|undefined{
 return state?.renewals.some(row=>row.nextAt<atMs-1)?{...state,renewals:state.renewals.filter(row=>row.nextAt>=atMs-1)}:state;
}
