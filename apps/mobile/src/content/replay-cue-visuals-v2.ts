/** Visual-only outcome and activation cues. No inferred proc outcome. */
import type {ClassId} from '../core/types';
import {resolveServerVisualIdentityV2} from './server-skill-visual-identity-v2';
import {CLASS_EFFECT_COLORS_V2,type SkillEffectShapeV2} from './skill-effects-v2';
import type {ElementVisualIdV2} from './elemental-effects-v2';
import type {ReplayCueV2,ReplayCueKindV2,ReplayDamageTypeV2} from './combat-replay-cues-v2';
export const REACTIVE_VISUAL_NAMES_V2={"IRONWARDEN":["Steady Guard","Last Bastion","Stand Together","Vengeful Rhythm"],"BASTION":["Immovability","Last Refuge","Seismic Guard","Unbroken Line"],"DREADGUARD":["Pain Dividend","Scar Pact","Oppressive Gaze","Predator","Unbroken Will"],"WAYFINDER":["Relentless Arrows","Trail Sense","Second Wind"],"RAVAGER":["Adrenaline","Relentless","Unchained","Kill Sustain"],"HEXWEAVER":["Thread Focus","Void Memory","Calm Mind"],"KNIFE_DANCER":["Endless Dance","Critical Tempo","Countercraft","Exit Wound"],"DAWNKEEPER":["Last Light","Grace"],"STONECALLER":["Echo Flow","Harmonic Circle"]} as const;
const slug=(name:string)=>name.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
const elements:Partial<Record<ReplayDamageTypeV2,ElementVisualIdV2>>={fire:'fire',ice:'frost',shadow:'shadow',nature:'nature'};
const outcome:Record<ReplayCueKindV2,{glyph:string;color:string;durationMs:number;shape:SkillEffectShapeV2}>={
 hit:{glyph:'✦',color:'#F4D6A3',durationMs:260,shape:'impact'},
 critical:{glyph:'✷',color:'#FFD36A',durationMs:380,shape:'burst'},
 miss:{glyph:'—',color:'#AAB7CA',durationMs:240,shape:'mark'},
 heal:{glyph:'+',color:'#94E6B1',durationMs:380,shape:'heal'},
 shield:{glyph:'⬡',color:'#8AC7FF',durationMs:380,shape:'shield'},
 periodic_damage:{glyph:'·',color:'#F07891',durationMs:200,shape:'impact'},
 periodic_heal:{glyph:'+',color:'#94E6B1',durationMs:200,shape:'heal'},
 passive:{glyph:'◇',color:'#D1B4F7',durationMs:300,shape:'rune'},
 capstone:{glyph:'✧',color:'#FFE29A',durationMs:480,shape:'rune'}
};
export function replayCueVisualV2(cue:ReplayCueV2,classId?:ClassId){
 const base=outcome[cue.kind];if(!base)return undefined;
 const identity=classId&&cue.abilityId?resolveServerVisualIdentityV2(classId,cue.abilityId):undefined;
 if(cue.kind==='passive'){
  if(!classId||!cue.abilityId)return undefined;
  const names:readonly string[]=REACTIVE_VISUAL_NAMES_V2[classId]??[];
  const name=names.find(n=>cue.abilityId==='V2_PASSIVE:'+n||cue.abilityId==='v2:passive:'+slug(classId)+':'+slug(n));
  if(!name)return undefined;
  return {...base,color:CLASS_EFFECT_COLORS_V2[classId],label:name,actorId:cue.actorId,targetId:cue.actorId};
 }
 if(cue.kind==='capstone'){
  if(identity?.kind!=='capstone')return undefined;
  return {...base,color:identity.visual?.color??base.color,label:identity.name,actorId:cue.actorId,targetId:cue.actorId};
 }
 // Confirmed outcome governs the effect; a compound skill's name never
 // overrides a miss, heal or shield. Skill identity supplies class tint only
 // for direct landed damage.
 const skill=identity?.kind==='skill'?identity:undefined;
 const landed=cue.kind==='hit'||cue.kind==='critical';
 return {...base,color:landed&&skill?.visual?skill.visual.color:base.color,
  shape:landed&&skill?.visual&&['impact','slash','burst','quake','arrow','volley','bolt','chain','flurry'].includes(skill.visual.shape)?skill.visual.shape:base.shape,
  label:skill?.name??cue.kind,actorId:cue.actorId,targetId:cue.targetId,
  feedback:combatFeedbackV2(cue),
  element:(landed||cue.kind==='periodic_damage')&&cue.damageType&&Object.prototype.hasOwnProperty.call(elements,cue.damageType)?elements[cue.damageType]:undefined};
}

/** Normalized anchors are a presentation choice, not combat position.
 * No assumed fallback target: unknown or duplicate anchors suppress the effect.
 */
export interface ReplayActorAnchorV2{readonly id:string;readonly x:number;readonly y:number}
export function replayVisualAnchorV2(visual:{actorId:string;targetId?:string;shape:SkillEffectShapeV2},anchors:readonly ReplayActorAnchorV2[]){
 if(!visual.targetId||anchors.length>32||new Set(anchors.map(a=>a.id)).size!==anchors.length||
  anchors.some(a=>!a.id||!Number.isFinite(a.x)||!Number.isFinite(a.y)||a.x<.1||a.x>.9||a.y<.1||a.y>.9))return undefined;
 const target=anchors.find(a=>a.id===visual.targetId),source=anchors.find(a=>a.id===visual.actorId);
 if(!target||!source)return undefined;
 const travel=['arrow','volley','bolt','chain'].includes(visual.shape)&&source.id!==target.id;
 return {source,target,travel};
}

/** Display confirmed values only. Never aggregate damage, invent healing,
 * convert a miss into a hit, or report a passive activation as damage. */
export function combatFeedbackV2(cue:Pick<ReplayCueV2,'kind'|'amount'>){
 if(cue.kind==='miss')return {text:'MISS',color:'#AAB7CA'};
 if(cue.kind==='passive'||cue.kind==='capstone'||typeof cue.amount!=='number'||!Number.isFinite(cue.amount)||cue.amount<=0)return undefined;
 const amount=cue.amount.toLocaleString('en-US',{maximumFractionDigits:2});
 const shield=cue.kind==='shield',heal=cue.kind==='heal'||cue.kind==='periodic_heal';
 return {text:shield?'Shield +'+amount:heal?'+'+amount:(cue.kind==='critical'?'CRIT −':'−')+amount,
 color:shield?'#8AC7FF':heal?'#94E6B1':cue.kind==='critical'?'#FFD36A':'#FF9B9B'};
}
