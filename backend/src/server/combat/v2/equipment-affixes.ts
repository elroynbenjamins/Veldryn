import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import {readSimplifiedCoreGemSourcesQA,type SimplifiedCoreGemSourceQA} from './simplified-core-gem-sources';
import {SIMPLIFIED_STAT_TAG_V2,simplifiedSpeedProjectionQA} from './simplified-speed-policy';
export {SIMPLIFIED_STAT_TAG_V2,simplifiedSpeedProjectionQA} from './simplified-speed-policy';
/**
 * Equipment 2.0 source-owned percentage affix contract.
 *
 * No new RNG, rerolls, rarity counts, or invented stat ranges here.
 * Authoritative item snapshots and the final approved rarity/tier policy
 * MUST be supplied by the server; this module never trusts client values.
 *
 * Roll values and ranges are fractional: .025 = 2.5% or 2.5 percentage
 * points depending on the stat. Advanced effects require explicit server caps.
 */
import type {CombatantDefinition,CombatStats,CombatV2EquipmentEffects} from '../types';
import type {GearSlotV2,ClassIdV2} from './build-contract';
import {CLASS_NAMES_V2} from './skill-catalog';
import {v2ServerPiece,v2ServerRecipeAndPiece} from '../../equipment/equipment-crafting-v2-manifest';
import {v2ServerCreateExactTemplate,v2ServerExactTemplateConsistent,
 type V2ExactEquipmentTemplate} from '../../equipment/equipment-crafting-v2-instances';
import {coreRollCandidateConsistent,simplifiedCoreRollCandidateConsistent,simplifiedInternalAffixId,type SimplifiedCoreRollCandidate,type SimplifiedCoreAffixId} from '../../equipment/equipment-crafting-v2-core-roll-policy';
import {V2_SERVER_AFFIX_RANGES,type V2Affix} from '../../equipment/equipment-crafting-v2-rolls';
import type {V2DraftItem} from '../../equipment/equipment-crafting-v2-transaction';
export type EquipmentAffixIdV2=
 'attack_pct'|'defense_pct'|'max_hp_pct'|'haste_pp'|
 'crit_rate_pp'|'crit_damage_pct'|'accuracy_pp'|'evasion_pp'|
 'penetration_pp'|'ward_pp'|'shield_strength_pct'|
 'class_healing_pct'|'hex_potency_pct'|'tenacity_pp'|'ability_damage_pct'|'forge_healing_power_pct';
/** Exact ORIGINAL Forge roll identities only. Potency stays unmapped until
 * its unambiguous mechanic is authored; NEVER convert it to Hex/Pure Damage. */
export const ORIGINAL_FORGE_COMBAT_AFFIX_MAP_V2:
 Readonly<Partial<Record<V2Affix,EquipmentAffixIdV2>>>={
 armor:'defense_pct',maxHp:'max_hp_pct',ward:'ward_pp',
 critRate:'crit_rate_pp',critDamage:'crit_damage_pct',
 haste:'haste_pp',penetration:'penetration_pp',accuracy:'accuracy_pp',
 tenacity:'tenacity_pp',abilityDamage:'ability_damage_pct',
 healingPower:'forge_healing_power_pct',
};

export interface EquipmentAffixDefinitionV2{
 readonly id:EquipmentAffixIdV2;
 readonly unit:'relative_percent'|'percentage_points';
 readonly slots:readonly GearSlotV2[];
 readonly runtime:'supported'|'pending_engine_extension';
}
export const EQUIPMENT_AFFIXES_V2:Readonly<Record<EquipmentAffixIdV2,EquipmentAffixDefinitionV2>>={
 attack_pct:{id:'attack_pct',unit:'relative_percent',slots:['weapon','gloves','amulet','ring'],runtime:'supported'},
 defense_pct:{id:'defense_pct',unit:'relative_percent',slots:['helmet','chest','legs','boots','offhand'],runtime:'supported'},
 max_hp_pct:{id:'max_hp_pct',unit:'relative_percent',slots:['helmet','chest','legs','cape','ring'],runtime:'supported'},
 haste_pp:{id:'haste_pp',unit:'percentage_points',slots:['gloves','boots','cape','ring','weapon'],runtime:'supported'},
 crit_rate_pp:{id:'crit_rate_pp',unit:'percentage_points',slots:['weapon','gloves','amulet','ring'],runtime:'supported'},
 crit_damage_pct:{id:'crit_damage_pct',unit:'relative_percent',slots:['weapon','amulet','ring'],runtime:'supported'},
 accuracy_pp:{id:'accuracy_pp',unit:'percentage_points',slots:['weapon','gloves','amulet','cape'],runtime:'supported'},
 evasion_pp:{id:'evasion_pp',unit:'percentage_points',slots:['helmet','gloves','boots','cape'],runtime:'supported'},
 penetration_pp:{id:'penetration_pp',unit:'percentage_points',slots:['weapon','gloves','amulet','ring'],runtime:'supported'},
 ward_pp:{id:'ward_pp',unit:'percentage_points',slots:['helmet','chest','cape','offhand'],runtime:'supported'},
 shield_strength_pct:{id:'shield_strength_pct',unit:'relative_percent',slots:['chest','gloves','cape','offhand'],runtime:'supported'},
 class_healing_pct:{id:'class_healing_pct',unit:'relative_percent',slots:['weapon','chest','amulet','offhand'],runtime:'supported'},
 hex_potency_pct:{id:'hex_potency_pct',unit:'relative_percent',slots:['weapon','amulet','ring','cape'],runtime:'supported'},
  // Original Forge 2.0 roll identities; generic Potency is deliberately NOT mapped.
  tenacity_pp:{id:'tenacity_pp',unit:'percentage_points',slots:['helmet','chest','legs','boots','offhand'],runtime:'supported'},
  ability_damage_pct:{id:'ability_damage_pct',unit:'relative_percent',slots:['weapon','gloves','amulet','ring'],runtime:'supported'},
  forge_healing_power_pct:{id:'forge_healing_power_pct',unit:'relative_percent',slots:['weapon','chest','amulet','offhand'],runtime:'supported'},
};
export interface AuthoredRollLimitV2{readonly min:number;readonly max:number}
/** Must originate from finalized, server-owned Equipment 2.0 roll policy. */
type OriginalCombatAffixIdV2=Exclude<EquipmentAffixIdV2,
 'tenacity_pp'|'ability_damage_pct'|'forge_healing_power_pct'>;
type ExtraForgeAffixIdV2=Exclude<EquipmentAffixIdV2,OriginalCombatAffixIdV2>;
export interface ServerAffixPolicyV2{
 // Keep the thirteen original Combat 2.0 policy entries mandatory, while
 // requiring a NEW Forge range only for an equipped source channel.
 readonly limits:Readonly<Record<OriginalCombatAffixIdV2,AuthoredRollLimitV2>&
   Partial<Record<ExtraForgeAffixIdV2,AuthoredRollLimitV2>>>;
 readonly countsByTierRarity:Readonly<Record<string,number>>;
 /** Approved server caps, NEVER arbitrary transport defaults. */
 readonly maxFinalHaste:number;
 readonly maxFinalCritChance:number;
 readonly maxFinalCritMultiplier:number;
 /** Mandatory server-owned totals when any advanced affix is equipped.
  * Do not substitute invented caps or silently truncate earned rolls. */
 readonly maxAdvancedEffects?:Readonly<CombatV2EquipmentEffects>;
}
export interface TrustedPersistedAffixV2{
 readonly id:EquipmentAffixIdV2;
 readonly value:number;
}
export interface TrustedEquipmentItemAffixesV2{
 readonly instanceId:string;
 readonly slot:GearSlotV2;
 readonly tier:string;
 readonly rarity:string;
 readonly quality:number;
 readonly affixes:readonly TrustedPersistedAffixV2[];
}
const isObject=(o:unknown):o is Record<string,unknown>=>Boolean(o)&&typeof o==='object'&&!Array.isArray(o);
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
const percent=(n:number)=>Math.round(n*100000)/100000;
const limit=(id:EquipmentAffixIdV2,policy:ServerAffixPolicyV2)=>{
 const range=policy.limits[id];
 if(!range||!finite(range.min)||!finite(range.max)||range.min<0||range.max>1||
   range.min>range.max)throw Error('combat_v2_missing_approved_roll_limit:'+id);
 return range;
};
function validateAffixesWithSourcePolicy(
 item:TrustedEquipmentItemAffixesV2,policy:ServerAffixPolicyV2,
 originalForgeVerified=false,
):readonly TrustedPersistedAffixV2[]{
 if(!item.instanceId||!Number.isInteger(item.quality)||item.quality<0||item.quality>100||
    !/^T[1-5]$/.test(item.tier)||!item.rarity||!Array.isArray(item.affixes))
   throw Error('combat_v2_invalid_authoritative_item');
 const authored=policy.countsByTierRarity[item.tier+':'+item.rarity];
 if(!Number.isSafeInteger(authored)||authored<0||authored>5)
   throw Error('combat_v2_missing_approved_roll_count');
 if(item.affixes.length>authored)
   throw Error('combat_v2_too_many_affix_rolls');
 const ids=new Set<string>();
 return item.affixes.map(row=>{
   if(!isObject(row)||typeof row.id!=='string'||!Object.prototype.hasOwnProperty.call(EQUIPMENT_AFFIXES_V2,row.id))
     throw Error('combat_v2_unknown_affix');
   const id=row.id as EquipmentAffixIdV2,definition=EQUIPMENT_AFFIXES_V2[id];
   // The ORIGINAL Forge roller selects from role weights and only favors
   // slot-specific stats 70% of the time. A legitimate original item can
   // therefore have a valid affix outside synthetic Combat slot preferences.
   // Only the separately verified exact-mint entrypoint below can request
   // this source-specific compatibility. Generic Combat snapshots cannot.
   if(!originalForgeVerified&&!definition.slots.includes(item.slot))
     throw Error('combat_v2_affix_slot_ineligible');
   if(ids.has(id))throw Error('combat_v2_duplicate_item_affix');
   ids.add(id);
   if(!finite(row.value))throw Error('combat_v2_invalid_roll_value');
   const bounds=limit(id,policy);
   if(row.value<bounds.min-1e-9||row.value>bounds.max+1e-9)
     throw Error('combat_v2_roll_outside_approved_range');
   // The values are copied; callers cannot mutate source item snapshots.
   return {id,value:percent(row.value)};
 });
}
/** Generic synthetic/other-item validation retains strict slot policy. */
export function validateTrustedAffixesV2(
 item:TrustedEquipmentItemAffixesV2,policy:ServerAffixPolicyV2,
):readonly TrustedPersistedAffixV2[]{
 return validateAffixesWithSourcePolicy(item,policy,false);
}
export interface AppliedEquipmentAffixV2{
 readonly instanceId:string;readonly id:EquipmentAffixIdV2;
 readonly value:number;readonly unit:'relative_percent'|'percentage_points';
}
export interface CompiledEquipmentAffixesV2{
 readonly actor:CombatantDefinition;
 readonly sources:readonly AppliedEquipmentAffixV2[];
}
/**
 * Apply after approved tier/quality/rarity BASE gear stats have already been
 * included in actor.stats. Cannot double-apply: needs a trusted explicit tag.
 * This is an opt-in advanced-effect bridge, not the final rarity/quality formula.
 */
function compileAffixesWithSourcePolicy(
 actor:CombatantDefinition,
 items:readonly TrustedEquipmentItemAffixesV2[],
 policy:ServerAffixPolicyV2,
 serverEnabled=false,
 originalForgeVerified=false,
 fixedSources:readonly AppliedEquipmentAffixV2[]=[],
):CompiledEquipmentAffixesV2{
 if(!serverEnabled)return {actor,sources:[]};
 if(actor.team!=='players'||!actor.combatV2||!actor.tags?.includes('combat-v2-gear-base-resolved')||
   actor.tags.includes('combat-v2-affixes-applied'))
   throw Error('combat_v2_affix_actor_not_ready');
 const ids=new Set<string>(),slots=new Set<GearSlotV2>();
 const all:AppliedEquipmentAffixV2[]=[];
 for(const item of items){
   if(ids.has(item.instanceId)||slots.has(item.slot))
     throw Error('combat_v2_affix_item_duplicate');
   ids.add(item.instanceId);slots.add(item.slot);
   for(const affix of validateAffixesWithSourcePolicy(
    item,policy,originalForgeVerified)){
     const definition=EQUIPMENT_AFFIXES_V2[affix.id];
     if(definition.runtime!=='supported')
       throw Error('combat_v2_affix_effect_unimplemented:'+affix.id);
     all.push({instanceId:item.instanceId,id:affix.id,value:affix.value,unit:definition.unit});
   }
 }
 // Fixed innate sources have already been checked against immutable QA templates.
 // Do not count these as random rolls or scale them by item rarity/quality.
 all.push(...fixedSources);
 // Sum percentage-point affixes additively; relative %-rolls multiply the
 // final authoritative base+equipment stats ONCE (not repeated per item).
 const get=(id:EquipmentAffixIdV2)=>all.filter(a=>a.id===id).reduce((n,a)=>n+a.value,0);
 const source=actor.stats;
 if(!finite(policy.maxFinalHaste)||!finite(policy.maxFinalCritChance)||
   !finite(policy.maxFinalCritMultiplier)||policy.maxFinalHaste<0||
   policy.maxFinalCritChance<0||policy.maxFinalCritMultiplier<1)
   throw Error('combat_v2_missing_approved_stat_caps');
 const stats:CombatStats={
   ...source,
   attackPower:percent(source.attackPower*(1+get('attack_pct'))),
   defense:percent(source.defense*(1+get('defense_pct'))),
   maxHp:percent(source.maxHp*(1+get('max_hp_pct'))),
   healingPower:percent(source.healingPower*(1+get('class_healing_pct'))),
   haste:percent(source.haste+get('haste_pp')),
   critChance:percent(source.critChance+get('crit_rate_pp')),
   critMultiplier:percent(source.critMultiplier*(1+get('crit_damage_pct'))),
 };
 const advanced:CombatV2EquipmentEffects={
   accuracyPp:percent(get('accuracy_pp')),
   evasionPp:percent(get('evasion_pp')),
   penetrationPp:percent(get('penetration_pp')),
   wardPp:percent(get('ward_pp')),
   shieldStrengthPct:percent(get('shield_strength_pct')),
   hexPotencyPct:percent(get('hex_potency_pct')),
   tenacityPp:percent(get('tenacity_pp')),
   abilityDamagePct:percent(get('ability_damage_pct')),
   forgeHealingPowerPct:percent(get('forge_healing_power_pct')),
 };
 const hasAdvanced=Object.values(advanced).some(value=>value>0);
 if(hasAdvanced){
   const caps=policy.maxAdvancedEffects;
   if(!caps)throw Error('combat_v2_missing_approved_advanced_affix_caps');
   for(const key of Object.keys(advanced) as (keyof CombatV2EquipmentEffects)[]){
     const actual=advanced[key]??0;
     // Old synthetic policies are permitted to omit NEW channels only
     // when those channels are exactly zero. An active Forge effect
     // absolutely requires an explicit server-authored cap.
     if(actual===0)continue;
     const cap=caps[key];
     if(!finite(cap)||cap<0||cap>1)
       throw Error('combat_v2_invalid_approved_advanced_affix_cap:'+key);
     if(actual>cap+1e-9)
       throw Error('combat_v2_advanced_affix_exceeds_approved_cap:'+key);
   }
 }
 if(stats.haste>policy.maxFinalHaste||stats.critChance>policy.maxFinalCritChance||
   stats.critMultiplier>policy.maxFinalCritMultiplier)
   throw Error('combat_v2_affix_exceeds_approved_stat_caps');
 if(!Object.values(stats).every(finite)||stats.maxHp<=0||stats.attackPower<0||stats.defense<0)
   throw Error('combat_v2_affix_invalid_computed_stats');
 return {
   actor:{...actor,tags:[...actor.tags,'combat-v2-affixes-applied'],stats,
     combatV2:{...actor.combatV2,
       equipmentEffects:advanced,
     }},
   sources:all,
 };
}

/** Standard trusted Combat 2.0 items still use original strict slot caps.
 * No generic/legacy item may request the original-Forge exception. */
export function compileTrustedEquipmentAffixesV2(
 actor:CombatantDefinition,items:readonly TrustedEquipmentItemAffixesV2[],
 policy:ServerAffixPolicyV2,serverEnabled=false,
):CompiledEquipmentAffixesV2{
 return compileAffixesWithSourcePolicy(actor,items,policy,serverEnabled,false);
}
export interface OriginalFrozenForgeAffixMintV2{
 readonly mint:V2DraftItem;
 readonly slot:GearSlotV2;
}
/** HIDDEN test-only. Call ONLY AFTER verifying the complete, current original
 * Forge ledger, claims and equipped custody under an authenticated account
 * transaction. This function checks original source recipe/roll again, then
 * permits ONLY its genuine stat/slot identity via the already implemented
 * Combat mechanic. It cannot authorize equipment or grant any items.
 *
 * Generic Potency remains rejected; forged role/slot/piece/rolls are denied.
 */
export function compileOriginalFrozenForgeAffixesV2(
 actor:CombatantDefinition,
 mints:readonly OriginalFrozenForgeAffixMintV2[],
 policy:ServerAffixPolicyV2,serverEnabled=false,
):CompiledEquipmentAffixesV2{
 if(!serverEnabled)throw Error('combat_v2_forge_original_slot_gate_off');
 if(!Array.isArray(mints)||mints.length===0||mints.length>10)
  throw Error('combat_v2_forge_original_mint_count_invalid');
 const rows:TrustedEquipmentItemAffixesV2[]=mints.map(({mint,slot})=>{
  if(!mint||!mint.exactItem||!mint.outcome||
   mint.exactItem.slot!==slot||mint.exactItem.pieceId!==mint.outcome.pieceId||
   !v2ServerExactTemplateConsistent(mint.exactItem))
   throw Error('combat_v2_forge_exact_mint_or_slot_invalid');
  const piece=v2ServerPiece(mint.exactItem.pieceId);
  const recipe=v2ServerRecipeAndPiece(mint.outcome.recipeId);
  if(!piece||!recipe||recipe.piece!==piece||
   piece.slot!==slot||piece.tier!==mint.exactItem.tier||
   JSON.stringify(v2ServerCreateExactTemplate(piece,mint.outcome))!==
    JSON.stringify(mint.exactItem))
   throw Error('combat_v2_forge_original_recipe_or_roll_mismatch');
  const item:V2ExactEquipmentTemplate=mint.exactItem;
  return {instanceId:mint.id,slot:item.slot,tier:'T'+item.tier,
   rarity:item.rarity,quality:item.quality,affixes:item.affixes.map((roll:V2ExactEquipmentTemplate['affixes'][number])=>{
    const mapped=ORIGINAL_FORGE_COMBAT_AFFIX_MAP_V2[roll.stat];
    if(!mapped)throw Error('combat_v2_forge_original_affix_unimplemented:'+roll.stat);
    const range=V2_SERVER_AFFIX_RANGES[roll.stat][item.tier-1];
    if(!range||roll.percent<range[0]-1e-7||
       roll.percent>range[1]+1e-7)
     throw Error('combat_v2_forge_original_affix_range_mismatch');
    return {id:mapped,value:Math.round(roll.percent/100*1e6)/1e6};
   })};
 });
 // Canonical original Forge slot roulette is authenticated separately by
 // its immutable mint/claim provenance. No client-provided "Forge" tag,
 // policy exception or generic affix snapshot can reach this branch.
 return compileAffixesWithSourcePolicy(actor,rows,policy,true,true);
}

/** Isolated launch QA only. Generic combat and historical Forge entrypoints
 * remain unchanged. The issuer callback MUST read a trusted fixture ledger;
 * structural roll validation alone is not ownership or entropy proof.
 * No production route may call this entrypoint. */
export function compileVerifiedCoreCandidateAffixesQA(
 actor:CombatantDefinition,
 principal:{accountId:string;characterId:string;classId:string;level:number},
 selected:readonly {candidateId:string;slot:GearSlotV2}[],
 lookup:(id:string)=>import('../../equipment/equipment-crafting-v2-core-catalogue').CoreContract|undefined,
 readVerified:(id:string)=>{accountId:string;characterId:string;candidateId:string;equippedSlot:GearSlotV2;roll:import('../../equipment/equipment-crafting-v2-core-roll-policy').CoreRollCandidate;mayMint:false;mayEquip:false}|undefined,
 policy:ServerAffixPolicyV2,
):CompiledEquipmentAffixesV2&{readonly fixedInnateSources:readonly AppliedEquipmentAffixV2[]}{
 if(process.env.NODE_ENV==='production'||!actor.id.startsWith('QA_PLAYER_')||!principal.accountId.startsWith('QA_')||!principal.characterId.startsWith('QA_')||
 (actor.classId!==principal.classId&&actor.classId!==CLASS_NAMES_V2[principal.classId as ClassIdV2])||actor.level!==principal.level||!Number.isSafeInteger(principal.level)||principal.level<1||principal.level>60||
 !selected.length||selected.length>10)throw Error('core_candidate_qa_scope');
 const fixedInnateSources:AppliedEquipmentAffixV2[]=[];
 const rows:TrustedEquipmentItemAffixesV2[]=selected.map(s=>{
  const r=readVerified(s.candidateId);
  if(!r||r.candidateId!==s.candidateId||r.accountId!==principal.accountId||r.characterId!==principal.characterId||
  r.equippedSlot!==s.slot||r.mayMint!==false||r.mayEquip!==false)throw Error('core_candidate_qa_custody');
  const c=lookup(r.roll.recipeId);
  if(!c||c.version!=='eq2-core-assembly-candidate-v1'||c.rollVersion!=='eq2-core-roll-candidate-v1'||
  c.identity.pieceId!==r.roll.pieceId||c.template.template.slot!==s.slot||
  (c.template.template.role!=='all'&&c.template.template.role!==actor.role)||
  (c.template.template.classRestriction&&c.template.template.classRestriction!==principal.classId)||
  principal.level<c.terms.wearLevelCandidate||
  !coreRollCandidateConsistent(r.roll,c.identity))throw Error('core_candidate_qa_contract');
  const fixedIds=new Set<string>();
  for(const innate of c.template.innate){
   if(!c.terms.blueprintRequired||!c.terms.blueprintId||innate.scaleWithRarityOrQuality!==false||
    !Number.isFinite(innate.value)||innate.value<=0||innate.value>100||
    !Array.isArray(innate.blockers)||innate.blockers.length!==0||
    !Object.hasOwn(EQUIPMENT_AFFIXES_V2,innate.stat)||fixedIds.has(innate.stat)||
    ['tenacity_pp','resolute_pp','hex_potency_pct','shield_strength_pct'].includes(innate.stat))throw Error('core_candidate_qa_innate_blocked');
   const id=innate.stat as EquipmentAffixIdV2,def=EQUIPMENT_AFFIXES_V2[id];
   if(def.unit!==innate.unit||def.runtime!=='supported'||!def.slots.includes(s.slot))throw Error('core_candidate_qa_innate_blocked');
   fixedIds.add(id);fixedInnateSources.push({instanceId:r.candidateId,id,unit:def.unit,value:percent(innate.value/100)});
  }
  return {instanceId:r.candidateId,slot:s.slot,tier:'T'+r.roll.tier,rarity:r.roll.rarity,quality:r.roll.quality,
   affixes:r.roll.affixes.map(a=>{const def=EQUIPMENT_AFFIXES_V2[a.id];if(!def||def.unit!==a.unit||def.runtime!=='supported')throw Error('core_candidate_qa_affix');
    return {id:a.id,value:a.percent/100};})};
 });
 const compiled=compileAffixesWithSourcePolicy(actor,rows,policy,true,true,fixedInnateSources);
 // Version the interpretation, not the immutable original item rolls.
 // Historical Forge and synthetic replay paths keep their old semantics.
 if(compiled.actor.combatV2?.equipmentEffects?.hexPotencyPct||compiled.actor.combatV2?.equipmentEffects?.shieldStrengthPct)throw Error('core_candidate_qa_retired_output_channel');
 return {...compiled,actor:{...compiled.actor,tags:[...compiled.actor.tags!,'combat-v2-core-unified-output-v1']},fixedInnateSources};
}

/** Simplified stat policy is explicit and never selected by a legacy item ID.
 * Speed is full value up to 20%, half marginal value thereafter. Evasion
 * receives 25% of effective Speed as probability points, not rating points.
 * This is a conservative starting balance hypothesis, not a final cap. */
export type SimplifiedCoreReceiptQA={
 accountId:string;characterId:string;candidateId:string;equippedSlot:GearSlotV2;
 roll:SimplifiedCoreRollCandidate;mayMint:false;mayEquip:false;
};
export type SimplifiedSetBonusQA={thresholdId:string;stat:'speed'|'abilityPower';value:number};
export function compileVerifiedSimplifiedCoreAffixesQA(
 actor:CombatantDefinition,
 principal:Parameters<typeof compileVerifiedCoreCandidateAffixesQA>[1],
 selected:readonly {candidateId:string;slot:GearSlotV2}[],
 lookup:Parameters<typeof compileVerifiedCoreCandidateAffixesQA>[3],
 readVerified:(id:string)=>SimplifiedCoreReceiptQA|undefined,
 policy:ServerAffixPolicyV2,
 setBonuses:readonly SimplifiedSetBonusQA[]=[],
 gemSource?:SimplifiedCoreGemSourceQA,
 effectSocketReviewQA=false,
):CompiledEquipmentAffixesV2&{readonly simplifiedSources:readonly {instanceId:string;id:SimplifiedCoreAffixId;value:number;unit:'relative_percent'|'percentage_points'}[];readonly simplifiedGemEvidence?:ReturnType<typeof readSimplifiedCoreGemSourcesQA>&{readonly actorDigest:string}}{
 if(process.env.NODE_ENV==='production'||!actor.id.startsWith('QA_PLAYER_')||!principal.accountId.startsWith('QA_')||!principal.characterId.startsWith('QA_')||
  (actor.classId!==principal.classId&&actor.classId!==CLASS_NAMES_V2[principal.classId as ClassIdV2])||actor.level!==principal.level||
  !Number.isSafeInteger(principal.level)||principal.level<1||principal.level>60||selected.length>10||
  actor.tags?.includes(SIMPLIFIED_STAT_TAG_V2))throw Error('simplified_core_qa_scope');
 const simplifiedSources:{instanceId:string;id:SimplifiedCoreAffixId;value:number;unit:'relative_percent'|'percentage_points'}[]=[];
 const fixedSources:AppliedEquipmentAffixV2[]=[];
 const verifiedCopies:SimplifiedCoreReceiptQA[]=[];
 const rows:TrustedEquipmentItemAffixesV2[]=selected.map(s=>{
  const r=readVerified(s.candidateId);
  if(!r||r.candidateId!==s.candidateId||r.accountId!==principal.accountId||r.characterId!==principal.characterId||
   r.equippedSlot!==s.slot||r.mayMint!==false||r.mayEquip!==false)throw Error('simplified_core_qa_custody');
  const c=lookup(r.roll.recipeId);
  // Require the new versioned authored template, never a V1 template alias.
  if(!c||c.version!=='eq2-core-assembly-candidate-v1'||c.rollVersion!=='eq2-core-roll-candidate-v2'||
   c.identity.pieceId!==r.roll.pieceId||c.template.template.slot!==s.slot||
   (c.template.template.role!=='all'&&c.template.template.role!==actor.role)||
   (c.template.template.classRestriction&&c.template.template.classRestriction!==principal.classId)||
   principal.level<c.terms.wearLevelCandidate||
   !simplifiedCoreRollCandidateConsistent(r.roll,c.identity))throw Error('simplified_core_qa_contract');
  verifiedCopies.push(r);
  const fixedIds=new Set<string>();
  for(const a of c.template.innate){
   if(!c.terms.blueprintRequired||!c.terms.blueprintId||a.scaleWithRarityOrQuality!==false||!finite(a.value)||a.value<=0||a.value>100||
    !Array.isArray(a.blockers)||a.blockers.length||fixedIds.has(a.stat))throw Error('simplified_core_qa_innate_blocked');
   const id=(a.stat==='speed_pp'?'haste_pp':a.stat==='ability_power_pct'?'ability_damage_pct':a.stat) as EquipmentAffixIdV2;
   const def=EQUIPMENT_AFFIXES_V2[id];
   if(!def||def.unit!==a.unit||def.runtime!=='supported'||!def.slots.includes(s.slot)||
    ['tenacity_pp','hex_potency_pct','shield_strength_pct','evasion_pp','forge_healing_power_pct','class_healing_pct'].includes(id))
    throw Error('simplified_core_qa_innate_blocked');
   fixedIds.add(a.stat);fixedSources.push({instanceId:r.candidateId,id,value:percent(a.value/100),unit:def.unit});
  }
  const affixes=r.roll.affixes.map(a=>{
   const id=simplifiedInternalAffixId(a.id),def=EQUIPMENT_AFFIXES_V2[id];
   if(!def||def.unit!==a.unit||def.runtime!=='supported')throw Error('simplified_core_qa_affix');
   simplifiedSources.push({instanceId:r.candidateId,id:a.id,value:percent(a.percent/100),unit:a.unit});
   return {id,value:a.percent/100};
  });
  return {instanceId:r.candidateId,slot:s.slot,tier:'T'+r.roll.tier,rarity:r.roll.rarity,quality:r.roll.quality,affixes};
 });
 // Keep the existing rarity, slot, cap and duplicate-copy validators.
 // Each new roll occupies one roll slot, not two projected engine channels.
 if(effectSocketReviewQA===true&&!gemSource)throw Error('simplified_core_qa_missing_effect_source');
 const gems=gemSource?readSimplifiedCoreGemSourcesQA(principal,verifiedCopies,gemSource,effectSocketReviewQA):undefined;
 for(const a of gems?.sources??[]){
  const id=(a.stat==='speed_pp'?'haste_pp':a.stat==='ability_power_pct'?'ability_damage_pct':a.stat) as EquipmentAffixIdV2;
  const def=EQUIPMENT_AFFIXES_V2[id];
  if(!def||def.unit!==a.unit||def.runtime!=='supported'||!finite(a.value)||a.value<=0)throw Error('simplified_core_qa_gem');
  // Gem sockets are not random affix slots. Both sources contribute to
  // the same pre-affix base arithmetic and retain independent provenance.
  fixedSources.push({instanceId:a.instanceId,id,value:a.value,unit:a.unit});
 }
 // Raw nominal Speed is not final action speed. Avoid rejecting an
 // otherwise legal diminished total in the internal representative pass.
 // The real server cap is validated again on final projected haste below.
 if(!finite(policy.maxFinalHaste)||policy.maxFinalHaste<0)throw Error('simplified_core_qa_speed_cap');
 const representativePolicy={...policy,maxFinalHaste:Math.max(policy.maxFinalHaste,actor.stats.haste+1)};
 const compiled=compileAffixesWithSourcePolicy(actor,rows,representativePolicy,true,true,fixedSources);
 const sum=(id:EquipmentAffixIdV2)=>compiled.sources.filter(a=>a.id===id).reduce((n,a)=>n+a.value,0);
 // Only exact, digest-audited static threshold rules may enter here.
 // Count each threshold/stat once, with the same cap and Speed curve as rolls.
 const seen=new Set<string>();
 for(const b of setBonuses){
  const key=b.thresholdId+':'+b.stat;
  if(!/^eq2_(?:rare_)?t5_[a-z0-9_]+:2$/.test(b.thresholdId)||!['speed','abilityPower'].includes(b.stat)||!finite(b.value)||b.value<=0||b.value>.04||seen.has(key))throw Error('simplified_core_qa_set_bonus');
  seen.add(key);
 }
 const setTotal=(stat:SimplifiedSetBonusQA['stat'])=>setBonuses.filter(b=>b.stat===stat).reduce((n,b)=>n+b.value,0);
 const skillSpeed=actor.combatV2?.simplifiedSkillSpeedQA??0;
 if(!finite(skillSpeed)||skillSpeed<0||skillSpeed>1)throw Error('simplified_core_qa_skill_speed');
 if(!selected.length&&setBonuses.length)throw Error('simplified_core_qa_empty_set_bonus');
 const rawSpeed=percent(skillSpeed+sum('haste_pp')+setTotal('speed')),speed=simplifiedSpeedProjectionQA(rawSpeed),abilityPower=percent(sum('ability_damage_pct')+setTotal('abilityPower'));
 const effects=compiled.actor.combatV2!.equipmentEffects!;
 const cap=(key:'evasionPp'|'forgeHealingPowerPct',value:number)=>{
  if(value===0)return;
  const max=policy.maxAdvancedEffects?.[key];
  if(!finite(max)||max<0||max>1||value>max+1e-9)throw Error('simplified_core_qa_effect_cap:'+key);
 };
 cap('evasionPp',speed.evasionPp);cap('forgeHealingPowerPct',abilityPower);
 if(abilityPower>0&&(!finite(policy.maxAdvancedEffects?.abilityDamagePct)||abilityPower>policy.maxAdvancedEffects!.abilityDamagePct!+1e-9))throw Error('simplified_core_qa_effect_cap:abilityDamagePct');
 const haste=percent(actor.stats.haste+speed.haste);
 if(haste>policy.maxFinalHaste)throw Error('simplified_core_qa_speed_cap');
 const finalActor:CombatantDefinition={...compiled.actor,
  tags:[...compiled.actor.tags!,'combat-v2-core-unified-output-v1',SIMPLIFIED_STAT_TAG_V2],
  stats:{...compiled.actor.stats,haste},
  combatV2:{...compiled.actor.combatV2!,simplifiedStatTotalsQA:{speed:rawSpeed,abilityPower},equipmentEffects:{...effects,
   evasionPp:speed.evasionPp,abilityDamagePct:abilityPower,forgeHealingPowerPct:abilityPower
  }}
 };
 return {...compiled,simplifiedSources,actor:finalActor,...(gems?{simplifiedGemEvidence:{...gems,actorDigest:enemyV2SnapshotDigest(finalActor)}}:{})};
}
