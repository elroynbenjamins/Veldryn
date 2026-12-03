/** Isolated saved EQ2 replacement projection. No client-supplied baseline,
 * policy, equipment snapshot or CP. The service provides an independently
 * verified class+skill-only actor for this exact saved revision.
 * Set effects remain explicitly excluded; this is not a full combat actor.
 */
import type {CombatantDefinition,CombatStats} from '../combat/types';
import {CLASS_ROLES_V2,GEAR_SLOTS_V2,type ClassIdV2,type GearSlotV2} from '../combat/v2/build-contract';
import {CLASS_NAMES_V2} from '../combat/v2/skill-catalog';
import {compileVerifiedCoreCandidateAffixesQA,compileTrustedEquipmentAffixesV2,type ServerAffixPolicyV2} from '../combat/v2/equipment-affixes';
import {applyExactSetStatCandidatesQA,type ApprovedSetPolicyV2,type ApprovedSetStatEffectV2} from '../combat/v2/equipment-set-effects';
import {projectSetImpactQA,type SetImpactAuditQA} from './equipment-crafting-v2-core-set-impact';
import {coreDigest,type CoreCatalogue} from './equipment-crafting-v2-core-catalogue';
import {readExactEquipmentEvidenceQA} from './equipment-crafting-v2-core-inspection-save-sql';
import {lockSaveTrainingOwner,readSaveTrainingSnapshot} from './equipment-crafting-v2-training-save-sql';
import type {StarterSqlDatabase} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
export const SAVE_EQUIPMENT_STAT_PROJECTION_RELEASED=false as const;
type Json=Record<string,unknown>;
type Evidence=Awaited<ReturnType<typeof readExactEquipmentEvidenceQA>>[number];
type Baseline={accountId:string;characterId:string;revision:number;actor:CombatantDefinition;policyVersion:string};
const fail=(s:string):never=>{throw Error('eq2_save_equipment_projection_'+s);};
const obj=(x:unknown):Json=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Json:fail('invalid_save');
const instance=(x:unknown):x is string=>typeof x==='string'&&/^qa:[a-f0-9]{64}$/.test(x);
const slots=GEAR_SLOTS_V2 as readonly string[];
const keys:readonly (keyof CombatStats)[]=['maxHp','attackPower','healingPower','defense','accuracy','evasion','critChance','critMultiplier','haste'];
const round=(n:number)=>Math.round(n*100000)/100000;
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
function configuration(items:readonly Evidence[],classId:ClassIdV2,level:number){
 const seen=new Set<string>();
 for(const {view:v} of items){
  if(!slots.includes(v.slot)||seen.has(v.slot)||level<v.wearLevel||(v.classRestriction!==null&&v.classRestriction!==classId)||(v.role!=='all'&&v.role!==CLASS_ROLES_V2[classId]))return fail('ineligible_loadout');
  seen.add(v.slot);
 }
 if(seen.has('offhand')&&items.find(e=>e.view.slot==='weapon')?.view.hands!=='one')return fail('incompatible_hands');
}
function compile(base:CombatantDefinition,p:StarterPrincipal,classId:ClassIdV2,level:number,items:readonly Evidence[],catalogue:CoreCatalogue,policy:ServerAffixPolicyV2,setRules:readonly ApprovedSetStatEffectV2[]=[],setCeilings?:ApprovedSetPolicyV2['ceilings']){
 configuration(items,classId,level);
 const byId=new Map(items.map(e=>[e.view.instanceId,e]));
 for(const e of items){const c=catalogue.lookup(e.roll.recipeId);if(!c||coreDigest(c)!==coreDigest(e.contract))return fail('catalogue_mismatch');}
 // These values were already scaled exactly once in the saved craft receipt.
 // Never pass them through resolveVerifiedEquipmentBaseV2 again.
 const stats={...base.stats};
 for(const {view:v} of items){stats.attackPower=round(stats.attackPower+v.baseStats.attack);stats.defense=round(stats.defense+v.baseStats.defense);stats.maxHp=round(stats.maxHp+v.baseStats.hp);}
 if(keys.some(k=>!finite(stats[k])||stats[k]<0)||stats.maxHp<=0)return fail('invalid_base_stats');
 const baseActor={...base,stats,tags:[...base.tags!,'combat-v2-gear-base-resolved']};
 const actor=setRules.length&&setCeilings?applyExactSetStatCandidatesQA(baseActor,setRules,setCeilings):baseActor;
 if(!items.length)return compileTrustedEquipmentAffixesV2(actor,[],policy,true).actor;
 return compileVerifiedCoreCandidateAffixesQA(actor,{...p,classId,level},items.map(e=>({candidateId:e.view.instanceId,slot:e.view.slot as GearSlotV2})),id=>catalogue.lookup(id),id=>{
  const e=byId.get(id);return e?{...p,candidateId:id,equippedSlot:e.view.slot as GearSlotV2,roll:e.roll,mayMint:false,mayEquip:false}:undefined;
 },policy).actor;
}
/** Read selected copy and entire currently equipped exact loadout under one
 * owner lock. Baseline is injected only by a trusted server/QA caller.
 */
export async function projectSaveEquipmentReplacementQA(db:StarterSqlDatabase,catalogue:CoreCatalogue,p:StarterPrincipal,candidateId:string,key:string,baseline:Baseline,policy:ServerAffixPolicyV2,setReview?:{audit:SetImpactAuditQA;ceilings:ApprovedSetPolicyV2['ceilings']}){
 if(process.env.NODE_ENV==='production'||!p.accountId.startsWith('QA_')||!p.characterId.startsWith('QA_')||!instance(candidateId)||typeof key!=='string'||key.length<32)return fail('disabled_scope');
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const v=await readSaveTrainingSnapshot(sql,p),c=obj(v.state.character),classId=c.classId as ClassIdV2,level=c.level as number;
  const actor=baseline.actor;
  if(baseline.accountId!==p.accountId||baseline.characterId!==p.characterId||baseline.revision!==v.revision||!baseline.policyVersion||!Object.hasOwn(CLASS_ROLES_V2,classId)||!Number.isSafeInteger(level)||level<1||level>60||
   !actor.id.startsWith('QA_PLAYER_')||actor.level!==level||actor.team!=='players'||actor.role!==CLASS_ROLES_V2[classId]||(actor.classId!==classId&&actor.classId!==CLASS_NAMES_V2[classId])||
   !actor.tags?.includes('combat-v2-class-base-only')||!actor.tags.includes('combat-v2')||actor.tags.some(t=>t.includes('gear-base-resolved')||t.includes('affixes-applied')||t.includes('set-bonus'))||!actor.combatV2||actor.combatV2.equipmentEffects||actor.alchemyModifiers||(actor.effectGems?.length??0)>0||keys.some(k=>!finite(actor.stats[k])||actor.stats[k]<0))return fail('baseline_mismatch');
  const equipment=c.equipment==null?{}:obj(c.equipment),instances=c.equipmentInstanceIds==null?{}:obj(c.equipmentInstanceIds);
  const occupied=[...new Set([...Object.keys(equipment),...Object.keys(instances)])].filter(s=>equipment[s]!=null||instances[s]!=null);
  if(occupied.some(s=>!slots.includes(s)||typeof equipment[s]!=='string'||!instance(instances[s])))return fail('legacy_or_invalid_equipment');
  const wornIds=occupied.map(s=>instances[s] as string);
  if(new Set(wornIds).size!==wornIds.length||wornIds.includes(candidateId))return fail('duplicate_or_already_equipped');
  const evidence=await readExactEquipmentEvidenceQA(sql,p,v.state,[candidateId,...wornIds],key);
  const candidate=evidence[0],before=evidence.slice(1);
  if(candidate.view.location!=='inventory'&&candidate.view.location!=='equipment_pouch')return fail('candidate_not_available');
  for(const e of before)if(e.view.location!=='equipped'||instances[e.view.slot]!==e.view.instanceId||equipment[e.view.slot]!==e.view.itemId)return fail('custody_mismatch');
  const after=[...before.filter(e=>e.view.slot!==candidate.view.slot),candidate];
  // Validate both configurations and catalogue before even a blocked preview.
  configuration(before,classId,level);configuration(after,classId,level);
  for(const e of evidence){const contract=catalogue.lookup(e.roll.recipeId);if(!contract||coreDigest(contract)!==coreDigest(e.contract))return fail('catalogue_mismatch');}
  const member=(e:Evidence)=>({itemId:e.view.itemId,slot:e.view.slot,setId:e.view.setId,recipeCatalogueDigest:e.contract.catalogueDigest,templateCatalogueDigest:e.contract.templateCatalogueDigest});
  const impact=projectSetImpactQA(before.map(member),after.map(member),setReview?.audit);
  const setChanges=impact.sets.filter(s=>s.before!==s.after).map(({setId,before,after})=>({setId,before,after}));
  const setImpact={sets:impact.sets,pending:impact.pending,releaseEnabled:false as const};
  if(!impact.canPreviewStatic)return {revision:v.revision,selectedId:candidateId,setChanges,setImpact,status:'set_effects_pending' as const,stats:[],effects:[],combatPowerDelta:null,released:false as const};
  const hasStatic=impact.beforeRules.length>0||impact.afterRules.length>0;
  if(hasStatic&&!setReview)return fail('missing_set_review');
  const old=compile(actor,p,classId,level,before,catalogue,policy,impact.beforeRules,setReview?.ceilings),next=compile(actor,p,classId,level,after,catalogue,policy,impact.afterRules,setReview?.ceilings);
  const stats=keys.map(stat=>({stat,before:old.stats[stat],after:next.stats[stat],delta:round(next.stats[stat]-old.stats[stat])}));
  const ae=old.combatV2?.equipmentEffects??{},be=next.combatV2?.equipmentEffects??{};
  const effects=([...new Set([...Object.keys(ae),...Object.keys(be)])] as (keyof typeof ae)[]).map(stat=>{const before=Number(ae[stat]??0),after=Number(be[stat]??0);return {stat,before,after,delta:round(after-before)};});
  return {revision:v.revision,selectedId:candidateId,setChanges,setImpact,status:hasStatic?'static_set_candidate_projection' as const:'base_and_affix_projection' as const,stats,effects,combatPowerDelta:null,released:false as const};
 });
}
