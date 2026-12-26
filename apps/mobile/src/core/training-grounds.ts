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
export type TrainingMode='damage'|'survival';
export type TrainingConfig={mode:TrainingMode;duration:typeof TRAINING_DURATIONS[number];hp:typeof TRAINING_HP[number];armor:typeof TRAINING_ARMOR[number];ward:typeof TRAINING_WARD[number];attack:typeof TRAINING_ATTACK[number];interval:typeof TRAINING_INTERVAL[number];damageType:typeof TRAINING_DAMAGE_TYPES[number];tonicId:TrainingTonic|null};
export const DEFAULT_TRAINING_CONFIG:TrainingConfig={mode:'damage',duration:60,hp:100000,armor:500,ward:0,attack:400,interval:2000,damageType:'physical',tonicId:null};
export function parseTrainingConfig(raw:unknown):TrainingConfig|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>,keys=Object.keys(DEFAULT_TRAINING_CONFIG);
 const has=(values:readonly unknown[],value:unknown)=>values.includes(value);
 if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k))||!has(['damage','survival'],x.mode)||!has(TRAINING_DURATIONS,x.duration)||!has(TRAINING_HP,x.hp)||!has(TRAINING_ARMOR,x.armor)||!has(TRAINING_WARD,x.ward)||!has(TRAINING_ATTACK,x.attack)||!has(TRAINING_INTERVAL,x.interval)||!has(TRAINING_DAMAGE_TYPES,x.damageType)||!(x.tonicId===null||has(TRAINING_TONICS,x.tonicId)))return null;
 // Disallow inactive options from changing the deterministic test seed.
 return {...x,...(x.mode==='damage'?{attack:DEFAULT_TRAINING_CONFIG.attack,interval:DEFAULT_TRAINING_CONFIG.interval,damageType:DEFAULT_TRAINING_CONFIG.damageType}:{hp:1000000,armor:0,ward:0})} as TrainingConfig;
}
export interface TrainingResult{version:'training-grounds-v1';characterId:string;characterName:string;classId:string;revision:number;skillMode:'selected'|'default';skills:string[];companionId:string|null;config:TrainingConfig;durationMs:number;reason:'victory'|'wipe'|'timeout';damage:number;dps:number|null;damageTaken:number;shieldAbsorbed:number;healing:number;playerHp:number;playerMaxHp:number;dummyHp:number;dummyMaxHp:number;breakdown:Array<{abilityId:string;label:string;amount:number}>;}
export function trainingComparable(a:TrainingResult,b:TrainingResult){return a.characterId===b.characterId&&(Object.keys(DEFAULT_TRAINING_CONFIG) as Array<keyof TrainingConfig>).filter(k=>k!=='tonicId').every(k=>a.config[k]===b.config[k]);}
