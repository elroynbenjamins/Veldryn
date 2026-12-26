/** Training Grounds is a bounded, rewardless preview. Shared wire contract:
 * only scenario choices and an owned tonic identifier, never actor stats. */
export const TRAINING_DURATIONS=[30,60,120] as const;
export const TRAINING_HP=[10000,100000,1000000] as const;
export const TRAINING_ARMOR=[0,500,1500,3000] as const;
export const TRAINING_WARD=[0,15,30,50] as const;
export const TRAINING_ATTACK=[150,400,1000,2500] as const;
export const TRAINING_INTERVAL=[1000,2000,3000] as const;
export const TRAINING_DAMAGE_TYPES=['physical','fire','ice','shadow','arcane','nature'] as const;
export const TRAINING_TONICS=['VIGOR_TONIC','GREATER_VIGOR_TONIC','OATH_VIGOR_TONIC','WARD_TONIC','GREATER_WARD_TONIC','OATH_WARD_TONIC','HARMONY_TONIC','GREATER_HARMONY_TONIC','OATH_HARMONY_TONIC'] as const;
export type TrainingTonic=typeof TRAINING_TONICS[number];
export const TRAINING_SUPPORT_HP=[3000,6000,12000] as const;
export const TRAINING_STAT_STEPS=[-20,-10,0,10,20] as const;
export const TRAINING_RATE_STEPS=[-10,-5,0,5,10] as const;
export const TRAINING_STAT_KEYS=['hp','attack','armor','healing','speed','crit'] as const;
export type TrainingStatKey=typeof TRAINING_STAT_KEYS[number];
export type TrainingStatDeltas={hp:typeof TRAINING_STAT_STEPS[number];attack:typeof TRAINING_STAT_STEPS[number];armor:typeof TRAINING_STAT_STEPS[number];healing:typeof TRAINING_STAT_STEPS[number];speed:typeof TRAINING_RATE_STEPS[number];crit:typeof TRAINING_RATE_STEPS[number]};
export const ZERO_TRAINING_STATS:TrainingStatDeltas={hp:0,attack:0,armor:0,healing:0,speed:0,crit:0};
export type TrainingSkillChoice={skillId:string;variantId:string};
export type TrainingBuild={kind:'saved'|'hypothetical';skills:TrainingSkillChoice[]|null;stats:TrainingStatDeltas};
export const SAVED_TRAINING_BUILD:TrainingBuild={kind:'saved',skills:null,stats:ZERO_TRAINING_STATS};
export type TrainingMode='damage'|'survival'|'support';
export type TrainingConfig={mode:TrainingMode;duration:typeof TRAINING_DURATIONS[number];hp:typeof TRAINING_HP[number];armor:typeof TRAINING_ARMOR[number];ward:typeof TRAINING_WARD[number];attack:typeof TRAINING_ATTACK[number];interval:typeof TRAINING_INTERVAL[number];damageType:typeof TRAINING_DAMAGE_TYPES[number];tonicId:TrainingTonic|null;supportHp:typeof TRAINING_SUPPORT_HP[number];build:TrainingBuild};
export const DEFAULT_TRAINING_CONFIG:TrainingConfig={mode:'damage',duration:60,hp:100000,armor:500,ward:0,attack:400,interval:2000,damageType:'physical',tonicId:null,supportHp:6000,build:SAVED_TRAINING_BUILD};
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:readonly string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const skillId=(v:unknown):v is string=>typeof v==='string'&&/^v2:skill:[a-z0-9_]+:[a-z0-9_]+(?::[a-z0-9_]+)?$/.test(v)&&v.length<=128;
export function parseTrainingBuild(raw:unknown):TrainingBuild|null{
 if(!plain(raw)||!exact(raw,['kind','skills','stats'])||(raw.kind!=='saved'&&raw.kind!=='hypothetical')||!plain(raw.stats)||!exact(raw.stats,TRAINING_STAT_KEYS))return null;
 const stats={...raw.stats} as TrainingStatDeltas;
 for(const k of TRAINING_STAT_KEYS){const values:readonly number[]=k==='speed'||k==='crit'?TRAINING_RATE_STEPS:TRAINING_STAT_STEPS;if(!values.includes(stats[k]))return null;}
 let skills:TrainingSkillChoice[]|null=null;
 if(raw.skills!==null){if(!Array.isArray(raw.skills)||raw.skills.length<1||raw.skills.length>3)return null;skills=[];
  for(const a of raw.skills){if(!plain(a)||!exact(a,['skillId','variantId'])||!skillId(a.skillId)||!skillId(a.variantId)||skills.some(x=>x.skillId===a.skillId))return null;skills.push({skillId:a.skillId,variantId:a.variantId});}}
 if(raw.kind==='saved'&&(skills!==null||TRAINING_STAT_KEYS.some(k=>stats[k]!==0)))return null;
 return {kind:raw.kind as TrainingBuild['kind'],skills,stats};
}
export function parseTrainingConfig(raw:unknown):TrainingConfig|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>,keys=Object.keys(DEFAULT_TRAINING_CONFIG);
 const has=(values:readonly unknown[],value:unknown)=>values.includes(value);
 if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k))||!has(['damage','survival','support'],x.mode)||!has(TRAINING_DURATIONS,x.duration)||!has(TRAINING_HP,x.hp)||!has(TRAINING_ARMOR,x.armor)||!has(TRAINING_WARD,x.ward)||!has(TRAINING_ATTACK,x.attack)||!has(TRAINING_INTERVAL,x.interval)||!has(TRAINING_DAMAGE_TYPES,x.damageType)||!(x.tonicId===null||has(TRAINING_TONICS,x.tonicId))||!has(TRAINING_SUPPORT_HP,x.supportHp))return null;
 const build=parseTrainingBuild(x.build);if(!build)return null;
 // Disallow inactive options from changing the deterministic test seed.
 return {...x,build,...(x.mode==='damage'?{attack:DEFAULT_TRAINING_CONFIG.attack,interval:DEFAULT_TRAINING_CONFIG.interval,damageType:DEFAULT_TRAINING_CONFIG.damageType,supportHp:DEFAULT_TRAINING_CONFIG.supportHp}:{hp:1000000,armor:0,ward:0,...(x.mode==='survival'?{supportHp:DEFAULT_TRAINING_CONFIG.supportHp}:{})})} as TrainingConfig;
}
export interface TrainingStatProfile{hp:number;attack:number;armor:number;healing:number;speed:number;crit:number}
export interface TrainingOptionSkill{skillId:string;name:string;variants:Array<{variantId:string;name:string}>}
export interface TrainingOptions{version:'training-options-v1';characterId:string;classId:string;revision:number;slots:2|3;canEditSkills:boolean;selectedSkills:TrainingSkillChoice[];skills:TrainingOptionSkill[]}
export interface TrainingSupportSummary{allyHealing:number;allyShieldGranted:number;allyShieldAbsorbed:number;alliesSurvived:number;alliesCount:number;allyEndHp:number;allyMaxHp:number}
export interface TrainingResult{version:'training-grounds-v1';characterId:string;characterName:string;classId:string;revision:number;skillMode:'selected'|'default';skills:string[];companionId:string|null;config:TrainingConfig;baselineStats:TrainingStatProfile;effectiveStats:TrainingStatProfile;support?:TrainingSupportSummary;durationMs:number;reason:'victory'|'wipe'|'timeout';damage:number;dps:number|null;damageTaken:number;shieldAbsorbed:number;healing:number;playerHp:number;playerMaxHp:number;dummyHp:number;dummyMaxHp:number;breakdown:Array<{abilityId:string;label:string;amount:number}>;}
export function trainingComparable(a:TrainingResult,b:TrainingResult){return a.characterId===b.characterId&&(Object.keys(DEFAULT_TRAINING_CONFIG) as Array<keyof TrainingConfig>).filter(k=>k!=='tonicId'&&k!=='build').every(k=>a.config[k]===b.config[k]);}
