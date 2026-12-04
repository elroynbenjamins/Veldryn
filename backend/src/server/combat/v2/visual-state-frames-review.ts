/** Private opt-in display snapshots. Sampling is at completed engine ticks,
 * not inferred from damage events. Never add these to canonical CombatResult. */
import type {CombatantState} from '../types';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
export const VISUAL_FRAME_INTERVAL_V2=500;
export const MAX_VISUAL_FRAMES_V2=362;
export interface VisualActorStateReviewV2{
 readonly actorId:string;readonly hp:number;readonly maxHp:number;readonly shield:number;
 readonly downed:boolean;readonly buffs:readonly string[];readonly debuffs:readonly string[];
}
export interface VisualStateFrameReviewV2{
 readonly atMs:number;readonly states:readonly VisualActorStateReviewV2[];
}
/** Status labels are deliberately coarse: do not expose source IDs, stack
 * internals, or infer what an unclassified modifier does. */
const labels:Readonly<Record<string,string>>=Object.freeze({
 haste:'Haste',ward:'Ward',elemental_ward:'Ward',ward_pct:'Ward',burn:'Burn',poison:'Poison',
 frost:'Frost',bleed:'Bleed',hex:'Hex',stun:'Stun',slow:'Slow',silence:'Silence',
});
const label=(tag:string|undefined,fallback:string)=>tag&&Object.prototype.hasOwnProperty.call(labels,tag)?labels[tag]:fallback;
export function captureVisualStateFrameV2(frames:VisualStateFrameReviewV2[],atMs:number,actors:readonly CombatantState[],terminal=false){
 if(!Number.isSafeInteger(atMs)||atMs<0||atMs>180000||actors.length<2||actors.length>5)throw Error('combat_v2_visual_frame_scope');
 const previous=frames[frames.length-1];
 if(previous&&atMs<previous.atMs)throw Error('combat_v2_visual_frame_order');
 if(!terminal&&previous&&atMs-previous.atMs<VISUAL_FRAME_INTERVAL_V2)return;
 const states=actors.map(a=>{
  const buffs=new Set<string>(),debuffs=new Set<string>();
  if(a.alive&&!a.downed){
   for(const p of a.periodic)if(p.expiresAt>atMs)(p.kind==='hot'?buffs:debuffs).add(p.kind==='hot'?'Healing over time':label(p.tag,'Damage over time'));
   for(const m of a.modifiers)if(m.expiresAt>atMs){
    if(m.kind==='buff')buffs.add(label(m.tag,'Buff'));
    else if(m.kind==='debuff')debuffs.add(label(m.tag,'Debuff'));
    else if(m.kind==='gem')buffs.add('Gem effect');
   }
  }
  return {actorId:a.definition.id,hp:a.hp,maxHp:a.definition.stats.maxHp,shield:a.shield,downed:!a.alive||a.downed||a.hp===0,buffs:[...buffs].sort(),debuffs:[...debuffs].sort()};
 });
 const frame={atMs,states};
 if(previous?.atMs===atMs)frames[frames.length-1]=frame;
 else{if(frames.length>=MAX_VISUAL_FRAMES_V2)throw Error('combat_v2_visual_frame_limit');frames.push(frame);}
}
export function visualFrameDigestV2(frames:readonly VisualStateFrameReviewV2[]){
 const chunks:string[]=[];
 for(let i=0;i<frames.length;i+=64)chunks.push(enemyV2SnapshotDigest(frames.slice(i,i+64)));
 return enemyV2SnapshotDigest(chunks);
}
