/** Disabled T1–T5 roll proposal. Historical Forge rolls are never reinterpreted.
 * No mint, item ownership, combat enablement or client-facing RNG entrypoint.
 */
import {V2_SERVER_RARITY_BANDS,V2_SERVER_RARITY_BASE_MULTIPLIER,V2_SERVER_AFFIX_RANGES,type V2Rarity,type V2Affix} from './equipment-crafting-v2-rolls';
export const CORE_ROLL_VERSION='eq2-core-roll-candidate-v1' as const;
export const CORE_ROLL_RELEASED=false as const;
export type CoreTier=1|2|3|4|5;
type Unit='relative_percent'|'percentage_points';
const mappings=[
 ['armor','defense_pct','relative_percent'],
 ['maxHp','max_hp_pct','relative_percent'],
 ['ward','ward_pp','percentage_points'],
 ['critRate','crit_rate_pp','percentage_points'],
 ['critDamage','crit_damage_pct','relative_percent'],
 ['haste','haste_pp','percentage_points'],
 ['penetration','penetration_pp','percentage_points'],
 ['accuracy','accuracy_pp','percentage_points'],
 ['abilityDamage','ability_damage_pct','relative_percent'],
 ['healingPower','forge_healing_power_pct','relative_percent'],
] as const satisfies readonly (readonly [V2Affix,string,Unit])[];
export type CoreAffixId=typeof mappings[number][1];
const round=(n:number)=>Math.round(n*100)/100;
export const CORE_AFFIXES=Object.freeze(mappings.map(([old,id,unit])=>{
 const historic=V2_SERVER_AFFIX_RANGES[old];
 return Object.freeze({id,unit,ranges:Object.freeze([...historic.map(pair=>Object.freeze([...pair] as [number,number])),
  Object.freeze([round(historic[3][0]*1.2),round(historic[3][1]*1.2)] as [number,number])])});
}));
/** Proposed launch distribution: honor 0.6% Epic / 0.1% Mythic.
 * Only Epic/common buckets differ from historical Forge draft. */
export const CORE_RARITY_BANDS=Object.freeze(V2_SERVER_RARITY_BANDS.map(b=>Object.freeze({...b,
 buckets:b.rarity==='epic'?6000:b.rarity==='common'?809000:b.buckets})));
const multipliers=Object.freeze({...V2_SERVER_RARITY_BASE_MULTIPLIER});
const fail=(s:string):never=>{throw Error('eq2_core_roll_'+s);};
const take=(rng:(max:number)=>number,max:number)=>{const n=rng(max);if(!Number.isSafeInteger(n)||n<0||n>=max)return fail('invalid_draw');return n;};
const tierOK=(n:number):n is CoreTier=>Number.isSafeInteger(n)&&n>=1&&n<=5;
export function coreQualityMultiplier(q:number){if(!Number.isSafeInteger(q)||q<0||q>100)return fail('invalid_quality');return .75+q*.005;}
export function coreRarityAt(sample:number){
 if(!Number.isSafeInteger(sample)||sample<0||sample>=1000000)return fail('invalid_rarity_sample');
 let cursor=0;
 const b=CORE_RARITY_BANDS.find(b=>{cursor+=b.buckets;return sample<cursor;});
 if(!b)return fail('invalid_distribution');return b;
}
export interface CoreRollIdentity {pieceId:string;recipeId:string;tier:CoreTier;templateDigest:string;recipeTermsDigest:string}
export interface CoreRollCandidate extends CoreRollIdentity {
 version:typeof CORE_ROLL_VERSION;rarity:V2Rarity;quality:number;baseStatMultiplier:number;
 affixes:readonly {id:CoreAffixId;unit:Unit;percent:number;grade:number}[];
 mayMint:false;mayEquip:false;combatReady:false;
}
function identity(i:CoreRollIdentity){
 return Boolean(i&&/^EQ2_[A-Z0-9_]+$/.test(i.pieceId)&&i.recipeId.startsWith(i.pieceId+'_')&&tierOK(i.tier)&&/^[a-f0-9]{64}$/.test(i.templateDigest)&&/^[a-f0-9]{64}$/.test(i.recipeTermsDigest));
}
const grade=(p:number,min:number,max:number)=>Math.max(0,Math.min(100,Math.round((p-min)/(max-min)*100)));
/** Same pool for every role, class and slot. The caller must bind the exact
 * staged identities; this test projection cannot authenticate a mint. */
export function previewCoreRoll(i:CoreRollIdentity,rng:(max:number)=>number):CoreRollCandidate{
 if(!identity(i)||typeof rng!=='function')return fail('invalid_identity');
 const band=coreRarityAt(take(rng,1000000)),q=Math.min(100,Math.floor(Math.pow(take(rng,1000000)/1000000,1.25)*101));
 const remaining=[...CORE_AFFIXES],affixes:CoreRollCandidate['affixes'][number][]=[];
 const count=i.tier>=3?band.affixesHighTier:band.affixesLowTier;
 for(let n=0;n<count;n++){
  const [a]=remaining.splice(take(rng,remaining.length),1);
  const [min,max]=a.ranges[i.tier-1];
  const percent=round(min+(max-min)*(band.low+(band.high-band.low)*take(rng,10001)/10000));
  affixes.push({id:a.id,unit:a.unit,percent,grade:grade(percent,min,max)});
 }
 return {pieceId:i.pieceId,recipeId:i.recipeId,tier:i.tier,templateDigest:i.templateDigest,recipeTermsDigest:i.recipeTermsDigest,version:CORE_ROLL_VERSION,rarity:band.rarity,quality:q,baseStatMultiplier:multipliers[band.rarity]*coreQualityMultiplier(q),affixes,mayMint:false,mayEquip:false,combatReady:false};
}
/** Structural check only; provenance and entropy receipts are separate. */
export function coreRollCandidateConsistent(r:CoreRollCandidate,i:CoreRollIdentity){
 if(!identity(i)||!identity(r)||r.version!==CORE_ROLL_VERSION||r.mayMint!==false||r.mayEquip!==false||r.combatReady!==false||
  r.pieceId!==i.pieceId||r.recipeId!==i.recipeId||r.tier!==i.tier||r.templateDigest!==i.templateDigest||r.recipeTermsDigest!==i.recipeTermsDigest)return false;
 const b=CORE_RARITY_BANDS.find(b=>b.rarity===r.rarity);
 if(!b||!Number.isSafeInteger(r.quality)||r.quality<0||r.quality>100||!Number.isFinite(r.baseStatMultiplier)||Math.abs(r.baseStatMultiplier-multipliers[r.rarity]*coreQualityMultiplier(r.quality))>1e-9)return false;
 if(!Array.isArray(r.affixes)||r.affixes.length!==(r.tier>=3?b.affixesHighTier:b.affixesLowTier)||new Set(r.affixes.map(a=>a.id)).size!==r.affixes.length)return false;
 return r.affixes.every(a=>{
  const d=CORE_AFFIXES.find(x=>x.id===a.id);if(!d||a.unit!==d.unit||!Number.isFinite(a.percent)||round(a.percent)!==a.percent)return false;
  const [min,max]=d.ranges[r.tier-1];
  return a.percent>=round(min+(max-min)*b.low)&&a.percent<=round(min+(max-min)*b.high)&&a.grade===grade(a.percent,min,max);
 });
}

/** Next launch candidate. V1 rolls and their deterministic draw order remain
 * immutable. This separate version has one Speed and one Ability Power roll.
 * The current pinned catalogue remains V1; the V2 receipt is QA-only until a
 * separately versioned catalogue and persistence policy are approved. */
export const SIMPLIFIED_CORE_ROLL_VERSION='eq2-core-roll-candidate-v2' as const;
export type SimplifiedCoreAffixId=Exclude<CoreAffixId,'haste_pp'|'ability_damage_pct'|'forge_healing_power_pct'>|'speed_pp'|'ability_power_pct';
export const SIMPLIFIED_CORE_AFFIXES=Object.freeze(CORE_AFFIXES.filter(a=>a.id!=='forge_healing_power_pct').map(a=>Object.freeze({
 ...a,id:(a.id==='haste_pp'?'speed_pp':a.id==='ability_damage_pct'?'ability_power_pct':a.id) as SimplifiedCoreAffixId
})));
export interface SimplifiedCoreRollCandidate extends Omit<CoreRollCandidate,'version'|'affixes'>{
 version:typeof SIMPLIFIED_CORE_ROLL_VERSION;
 affixes:readonly {id:SimplifiedCoreAffixId;unit:Unit;percent:number;grade:number}[];
}
export function previewSimplifiedCoreRoll(i:CoreRollIdentity,rng:(max:number)=>number):SimplifiedCoreRollCandidate{
 if(!identity(i)||typeof rng!=='function')return fail('invalid_identity');
 const band=coreRarityAt(take(rng,1000000)),q=Math.min(100,Math.floor(Math.pow(take(rng,1000000)/1000000,1.25)*101));
 const remaining=[...SIMPLIFIED_CORE_AFFIXES],affixes:SimplifiedCoreRollCandidate['affixes'][number][]=[];
 const count=i.tier>=3?band.affixesHighTier:band.affixesLowTier;
 for(let n=0;n<count;n++){
  const [a]=remaining.splice(take(rng,remaining.length),1);
  const [min,max]=a.ranges[i.tier-1];
  const percent=round(min+(max-min)*(band.low+(band.high-band.low)*take(rng,10001)/10000));
  affixes.push({id:a.id,unit:a.unit,percent,grade:grade(percent,min,max)});
 }
 return {...i,version:SIMPLIFIED_CORE_ROLL_VERSION,rarity:band.rarity,quality:q,baseStatMultiplier:multipliers[band.rarity]*coreQualityMultiplier(q),affixes,mayMint:false,mayEquip:false,combatReady:false};
}
/** A mathematical projection to existing internal engine IDs, not a migrated
 * or authorized V1 receipt. One source maps to exactly one representative. */
export function simplifiedInternalAffixId(id:SimplifiedCoreAffixId):CoreAffixId{
 return id==='speed_pp'?'haste_pp':id==='ability_power_pct'?'ability_damage_pct':id;
}
export function simplifiedCoreRollCandidateConsistent(r:SimplifiedCoreRollCandidate,i:CoreRollIdentity){
 if(!r||r.version!==SIMPLIFIED_CORE_ROLL_VERSION||!Array.isArray(r.affixes)||
  r.affixes.some(a=>!a||!SIMPLIFIED_CORE_AFFIXES.some(d=>d.id===a.id)))return false;
 // Both policies intentionally retain the representative ranges, grades,
 // rarity and quality. Reuse mathematical V1 checks only after V2 identity.
 return coreRollCandidateConsistent({...r,version:CORE_ROLL_VERSION,
  affixes:r.affixes.map(a=>({...a,id:simplifiedInternalAffixId(a.id)}))},i);
}
