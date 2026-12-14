/** V116: native live Equipment 2.0 projection for the compact World Boss
 * engine. The current mobile catalogue and historical roll versions differ
 * from the old experimental exact-trait receipt schema. Do not synthesize
 * experimental receipts or apply their rarity/quality multipliers twice.
 */
import type {CombatantDefinition} from '../types';
import {GEAR_SLOTS_V2,type GearSlotV2} from './build-contract';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import {assertWorldBossExtrasV118,applyWorldBossPermanentExtrasV118,type WorldBossExtrasV118} from './world-boss-extras-v118';
import {findEffectGem,type GemGrade} from '../../equipment/gems/gem-catalog-v1';
import {summarizeGemLoadoutV1,type GemLoadoutEntryV1} from '../../equipment/gems/gem-runtime-v1';

export const WORLD_BOSS_CANONICAL_EQUIPMENT_POLICY_V116='wb_live_equipment_v116' as const;
const SECONDARY=['maxHp','armor','ward','tenacity','haste','power','attack','accuracy','penetration','potency','critRate','critDamage','evasion','abilityDamage','healingPower'] as const;
type Secondary=Record<typeof SECONDARY[number],number>;
type Primary={hp:number;attack:number;defense:number};
export interface WorldBossCanonicalEquipmentV116{
 readonly policy:typeof WORLD_BOSS_CANONICAL_EQUIPMENT_POLICY_V116;
 readonly characterId:string;readonly gameRevision:number;
 readonly pieces:readonly {slot:GearSlotV2;itemId:string;instanceId:string;receiptDigest:string;rank:number;
  primary:Readonly<Primary>;statGemId:string|null;effectGemId:string|null;
  /** Original socket roll, not a precomputed combat multiplier. */
  effectGemRollPercent?:number}[];
 readonly secondary:Readonly<Secondary>;
 /** Legacy socket ratios are separate from canonical stat gems. */
 readonly legacyStatGemRatios:Readonly<Primary>;
 readonly pendingSetHooks:readonly string[];
 readonly extras?:WorldBossExtrasV118;
 readonly digest:string;
}
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9:_-]{0,127}$/.test(s);
const hash=(s:unknown)=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const bounded=(n:unknown,max:number):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=max;
const primary=(p:Primary,max:number)=>p&&Object.keys(p).length===3&&[p.hp,p.attack,p.defense].every(n=>bounded(n,max));
export function sealWorldBossCanonicalEquipmentV116(input:Omit<WorldBossCanonicalEquipmentV116,'digest'>):WorldBossCanonicalEquipmentV116{
 const s={...structuredClone(input),digest:enemyV2SnapshotDigest(input)};
 assertWorldBossCanonicalEquipmentV116(s,input.characterId,input.gameRevision);return s;
}
export function assertWorldBossCanonicalEquipmentV116(s:WorldBossCanonicalEquipmentV116,characterId:string,revision:number){
 if(!s||s.policy!==WORLD_BOSS_CANONICAL_EQUIPMENT_POLICY_V116||s.characterId!==characterId||!id(characterId)||
  s.gameRevision!==revision||!Number.isSafeInteger(revision)||revision<1||!Array.isArray(s.pieces)||s.pieces.length>10||
  s.pieces.some(p=>!p||!GEAR_SLOTS_V2.includes(p.slot)||!id(p.itemId)||!id(p.instanceId)||!hash(p.receiptDigest)||
   !Number.isInteger(p.rank)||p.rank<0||p.rank>4||!primary(p.primary,1e6)||
   !(p.statGemId===null||id(p.statGemId))||!(p.effectGemId===null||id(p.effectGemId))||
   (p.effectGemRollPercent!==undefined&&(p.effectGemId===null||!Number.isInteger(p.effectGemRollPercent)||
    p.effectGemRollPercent<80||p.effectGemRollPercent>120||p.effectGemRollPercent%5!==0)))||
  new Set(s.pieces.map(p=>p.slot)).size!==s.pieces.length||new Set(s.pieces.map(p=>p.instanceId)).size!==s.pieces.length||
  !s.secondary||Object.keys(s.secondary).length!==SECONDARY.length||SECONDARY.some(k=>!bounded(s.secondary[k],10))||
  !primary(s.legacyStatGemRatios,10)||!Array.isArray(s.pendingSetHooks)||s.pendingSetHooks.some(p=>!id(p))||!hash(s.digest))
  return fail('canonical_equipment_invalid');
 const {digest,...payload}=s;
 if(enemyV2SnapshotDigest(payload)!==digest)return fail('canonical_equipment_digest_mismatch');
 // Check catalogue, grade and resonance on every thaw, before an attempt is consumed.
 worldBossEffectGemsV117(s);
 if(s.extras)assertWorldBossExtrasV118(s.extras);
}
/** Reconstruct effect gem strengths from the immutable physical sockets and
 * current authored catalogue. Do not feed stat sockets through this lane. */
export function worldBossEffectGemsV117(s:WorldBossCanonicalEquipmentV116){
 const entries:GemLoadoutEntryV1[]=s.pieces.flatMap(p=>{
  if(p.effectGemId===null)return [];
  const match=/^gem:(effect_[a-z_]+):g([1-5])$/.exec(p.effectGemId);
  if(!match||!findEffectGem(match[1]))return fail('canonical_effect_gem_unsupported');
  const grade=Number(match[2]) as GemGrade;
  return [{equipmentItemId:p.instanceId,sockets:{effect:{familyId:match[1],grade,
   ...(p.effectGemRollPercent===undefined?{}:{rollPercent:p.effectGemRollPercent})}}}];
 });
 return summarizeGemLoadoutV1(entries).effects;
}
export function applyWorldBossCanonicalEquipmentV116(actor:CombatantDefinition,s:WorldBossCanonicalEquipmentV116,characterId:string,revision:number){
 assertWorldBossCanonicalEquipmentV116(s,characterId,revision);
 if(!actor.combatV2||actor.tags?.includes('wb-canonical-equipment-v116'))return fail('canonical_equipment_actor');
 // Current Equipment 2.0 sets have static bonuses, including T5. Do not
 // invent procs for legacy conditional set descriptions.
 const effectGems=worldBossEffectGemsV117(s);
 if(s.pendingSetHooks.length)return fail('canonical_set_trigger_pending');
 const p=s.pieces.reduce((a,x)=>({hp:a.hp+x.primary.hp,attack:a.attack+x.primary.attack,defense:a.defense+x.primary.defense}),{hp:0,attack:0,defense:0});
 const b=s.secondary,g=s.legacyStatGemRatios,base=actor.stats;
 const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n));
 const attack=(base.attackPower+p.attack)*(1+b.attack)*(1+g.attack);
 // Candidate compact scaling: support output grows with attack gear, retaining
 // the class kit's healing-to-attack ratio, as the live co-op adapter does.
 const healing=base.healingPower*(attack/Math.max(1,base.attackPower))*(1+b.potency);
 const ability=clamp(b.abilityDamage,0,.5),healAbility=clamp(b.healingPower,0,.5);
 const equipped:CombatantDefinition={...actor,tags:[...(actor.tags??[]),'wb-canonical-equipment-v116','combat-v2-core-unified-output-v1'],
  ...(effectGems.length?{effectGems}:{}),
  stats:{...base,maxHp:Math.max(1,Math.ceil((base.maxHp+p.hp)*(1+b.maxHp)*(1+g.hp))),
   attackPower:attack,defense:(base.defense+p.defense)*(1+b.armor)*(1+g.defense),healingPower:healing,
   critChance:clamp(base.critChance+b.critRate,0,.75),critMultiplier:clamp(base.critMultiplier+b.critDamage,1,3),
   haste:base.haste+b.haste},
  combatV2:{...actor.combatV2,equipmentEffects:{
   accuracyPp:clamp(b.accuracy,0,1),evasionPp:clamp(b.evasion,0,.5),wardPp:clamp(b.ward,0,1),
   penetrationPp:clamp(b.penetration,0,1),tenacityPp:clamp(b.tenacity,0,1),hexPotencyPct:0,
   shieldStrengthPct:healAbility,abilityDamagePct:ability,forgeHealingPowerPct:healAbility,
  }}};
 return s.extras?applyWorldBossPermanentExtrasV118(equipped,s.extras):equipped;
}
