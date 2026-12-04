import {hasPrivateConditionalDefinitionQA} from '../combat/v2/equipment-private-hit-qa-v22';
import {projectSimplifiedCompanionAssistQA,type SimplifiedCompanionSourceQA} from '../companions/simplified-character-assist-review';
import {projectSimplifiedChoiceStatsQA,type ChoicePlayerSource} from '../combat/v2/choice-progression-engine-authority';
import type {SimplifiedCoreGemSourceQA} from '../combat/v2/simplified-core-gem-sources';
import type {StarterSqlTransaction} from './equipment-crafting-v2-starter-material-sql-adapter';
import {reviewSimplifiedRatingInputsQA} from '../combat/v2/role-rating-candidate-review';
import {simplifiedSpeedProjectionQA} from '../combat/v2/simplified-speed-policy';
/** Isolated saved EQ2 replacement projection. No client-supplied baseline,
 * policy, equipment snapshot or CP. The service provides an independently
 * verified class+skill-only actor for this exact saved revision.
 * Set effects remain explicitly excluded; this is not a full combat actor.
 */
import type {CombatantDefinition,CombatStats} from '../combat/types';
import {CLASS_ROLES_V2,GEAR_SLOTS_V2,type ClassIdV2,type GearSlotV2} from '../combat/v2/build-contract';
import {CLASS_NAMES_V2} from '../combat/v2/skill-catalog';
import {issueClassOnlyActorV2,type ApprovedClassBaselinePolicyV2} from '../combat/v2/class-baseline';
import {compileServerSkillBuildV2} from '../combat/v2/skill-effects';
import type {BuildSelectionV2} from '../combat/v2/build-contract';
import {reviewEquipmentStatFocusQA} from './equipment-crafting-v2-stat-focus';
import {compileVerifiedCoreCandidateAffixesQA,compileVerifiedSimplifiedCoreAffixesQA,compileTrustedEquipmentAffixesV2,type ServerAffixPolicyV2,type SimplifiedSetBonusQA} from '../combat/v2/equipment-affixes';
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
type SavedBaselineSource={classPolicy:ApprovedClassBaselinePolicyV2};
const fail=(s:string):never=>{throw Error('eq2_save_equipment_projection_'+s);};
const obj=(x:unknown):Json=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Json:fail('invalid_save');
const instance=(x:unknown):x is string=>typeof x==='string'&&/^qa:[a-f0-9]{64}$/.test(x);
const slots=GEAR_SLOTS_V2 as readonly string[];
const keys:readonly (keyof CombatStats)[]=['maxHp','attackPower','healingPower','defense','accuracy','evasion','critChance','critMultiplier','haste'];
const round=(n:number)=>Math.round(n*100000)/100000;
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
/** Same-snapshot server compilation of QA-saved skill IDs. No equipment or
 * arbitrary stat payload is read from the build. Numeric profiles must come
 * from a trusted server caller, not from the save or mobile request. */
function savedBaselineQA(p:StarterPrincipal,revision:number,c:Json,classId:ClassIdV2,level:number,source:SavedBaselineSource,simplified=false):Baseline{
 const role=CLASS_ROLES_V2[classId];
 if(!role||!Number.isSafeInteger(level)||level<1||level>60)return fail('invalid_saved_class');
 const raw=obj(c.equipmentV2SkillBuildQA);
 if(Object.keys(raw).sort().join(',')!=='activeSkills,capstoneId,signaturePassiveIds,specializationId,talentRanks'||!(raw.specializationId===null||typeof raw.specializationId==='string')||!(raw.capstoneId===null||typeof raw.capstoneId==='string')||!Array.isArray(raw.activeSkills)||raw.activeSkills.some(x=>{const r=obj(x);return Object.keys(r).sort().join(',')!=='skillId,variantId'||typeof r.skillId!=='string'||typeof r.variantId!=='string';})||!Array.isArray(raw.signaturePassiveIds)||raw.signaturePassiveIds.some(x=>typeof x!=='string')||Object.values(obj(raw.talentRanks)).some(x=>typeof x!=='number'||!Number.isSafeInteger(x)))return fail('invalid_saved_skill_build');
 const profile=source.classPolicy.profiles[classId];if(!profile)return fail('missing_class_profile');
 const verified={classId,level,ownedInstanceIds:new Set<string>()};
 const actorSource:CombatantDefinition={id:'QA_PLAYER_'+p.characterId,name:CLASS_NAMES_V2[classId],classId,level,team:'players',role,stats:profile.statsAtLevel(level),basicAttackMs:profile.basicAttackMs,basicAttackCoeff:profile.basicAttackCoeff,abilities:[...profile.abilities]};
 const classOnly=issueClassOnlyActorV2(actorSource,verified,source.classPolicy);
 const selected:BuildSelectionV2={specializationId:raw.specializationId as string|null,activeSkills:raw.activeSkills as BuildSelectionV2['activeSkills'],talentRanks:raw.talentRanks as BuildSelectionV2['talentRanks'],signaturePassiveIds:raw.signaturePassiveIds as string[],capstoneId:raw.capstoneId as string|null,equipment:{}};
 const actor=compileServerSkillBuildV2(true,{actor:classOnly,verified,selected,ownedItemsById:{},setsById:{}},false,simplified);
 return {...p,revision,actor,policyVersion:source.classPolicy.version};
}
function configuration(items:readonly Evidence[],classId:ClassIdV2,level:number){
 const seen=new Set<string>();
 for(const {view:v} of items){
  if(!slots.includes(v.slot)||seen.has(v.slot)||level<v.wearLevel||(v.classRestriction!==null&&v.classRestriction!==classId)||(v.role!=='all'&&v.role!==CLASS_ROLES_V2[classId]))return fail('ineligible_loadout');
  seen.add(v.slot);
 }
 if(seen.has('offhand')&&items.find(e=>e.view.slot==='weapon')?.view.hands!=='one')return fail('incompatible_hands');
}
function compile(base:CombatantDefinition,p:StarterPrincipal,classId:ClassIdV2,level:number,items:readonly Evidence[],catalogue:CoreCatalogue,policy:ServerAffixPolicyV2,setRules:readonly ApprovedSetStatEffectV2[]=[],setCeilings?:ApprovedSetPolicyV2['ceilings'],simplifiedSetRules:readonly SimplifiedSetBonusQA[]=[],simplified=false,gemSource?:SimplifiedCoreGemSourceQA){
 configuration(items,classId,level);
 const byId=new Map(items.map(e=>[e.view.instanceId,e]));
 for(const e of items){const c=catalogue.lookup(e.roll.recipeId);if(!c||coreDigest(c)!==coreDigest(e.contract))return fail('catalogue_mismatch');}
 // These values were already scaled exactly once in the saved craft receipt.
 // Never pass them through resolveVerifiedEquipmentBaseV2 again.
 const stats={...base.stats};
 for(const {view:v} of items){stats.attackPower=round(stats.attackPower+v.baseStats.attack);stats.defense=round(stats.defense+v.baseStats.defense);stats.maxHp=round(stats.maxHp+v.baseStats.hp);}
 if(keys.some(k=>!finite(stats[k])||stats[k]<0)||stats.maxHp<=0)return fail('invalid_base_stats');
 const baseActor={...base,stats,tags:[...base.tags!,'combat-v2-gear-base-resolved']};
 // Reached static rules must never silently disappear when a trusted cap
 // policy is missing. This also protects the current-loadout preview.
 if(setRules.length&&!setCeilings)return fail('missing_static_set_ceilings');
 const actor=setRules.length&&setCeilings?applyExactSetStatCandidatesQA(baseActor,setRules,setCeilings):baseActor;
 // A mixed historical/simplified loadout is not a valid projected build.
 if(simplified){
  if(items.some(e=>e.roll.version!=='eq2-core-roll-candidate-v2'))return fail('mixed_roll_policy');
  return compileVerifiedSimplifiedCoreAffixesQA(actor,{...p,classId,level},items.map(e=>({candidateId:e.view.instanceId,slot:e.view.slot as GearSlotV2})),id=>catalogue.lookup(id),id=>{
   const e=byId.get(id);return e&&e.roll.version==='eq2-core-roll-candidate-v2'?{...p,candidateId:id,equippedSlot:e.view.slot as GearSlotV2,roll:e.roll,mayMint:false,mayEquip:false}:undefined;
  },policy,simplifiedSetRules,gemSource,gemSource!==undefined).actor;
 }
 if(gemSource||simplifiedSetRules.length||items.some(e=>e.roll.version==='eq2-core-roll-candidate-v2'))return fail('mixed_roll_policy');
 if(!items.length)return compileTrustedEquipmentAffixesV2(actor,[],policy,true).actor;
 return compileVerifiedCoreCandidateAffixesQA(actor,{...p,classId,level},items.map(e=>({candidateId:e.view.instanceId,slot:e.view.slot as GearSlotV2})),id=>catalogue.lookup(id),id=>{
  const e=byId.get(id);return e&&e.roll.version==='eq2-core-roll-candidate-v1'?{...p,candidateId:id,equippedSlot:e.view.slot as GearSlotV2,roll:e.roll,mayMint:false,mayEquip:false}:undefined;
 },policy).actor;
}
/** Read selected copy and entire currently equipped exact loadout under one
 * owner lock. Baseline is injected only by a trusted server/QA caller.
 */
export async function projectSaveEquipmentReplacementQA(db:StarterSqlDatabase,catalogue:CoreCatalogue,p:StarterPrincipal,candidateId:string,key:string,baselineInput:Baseline|SavedBaselineSource,policy:ServerAffixPolicyV2,setReview?:{audit:SetImpactAuditQA;ceilings:ApprovedSetPolicyV2['ceilings']}){
 if(process.env.NODE_ENV==='production'||!p.accountId.startsWith('QA_')||!p.characterId.startsWith('QA_')||!instance(candidateId)||typeof key!=='string'||key.length<32)return fail('disabled_scope');
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const v=await readSaveTrainingSnapshot(sql,p),c=obj(v.state.character),classId=c.classId as ClassIdV2,level=c.level as number;
  const equipment=c.equipment==null?{}:obj(c.equipment),instances=c.equipmentInstanceIds==null?{}:obj(c.equipmentInstanceIds);
  const occupied=[...new Set([...Object.keys(equipment),...Object.keys(instances)])].filter(s=>equipment[s]!=null||instances[s]!=null);
  if(occupied.some(s=>!slots.includes(s)||typeof equipment[s]!=='string'||!instance(instances[s])))return fail('legacy_or_invalid_equipment');
  const wornIds=occupied.map(s=>instances[s] as string);
  if(new Set(wornIds).size!==wornIds.length||wornIds.includes(candidateId))return fail('duplicate_or_already_equipped');
  // Determine the exact candidate policy from the owner-locked receipt before compiling skills.
  const evidence=await readExactEquipmentEvidenceQA(sql,p,v.state,[candidateId,...wornIds],key);
  const simplified=evidence[0].roll.version==='eq2-core-roll-candidate-v2';
  const baseline='classPolicy' in baselineInput?savedBaselineQA(p,v.revision,c,classId,level,baselineInput,simplified):baselineInput;
  const actor=baseline.actor;
  if(baseline.accountId!==p.accountId||baseline.characterId!==p.characterId||baseline.revision!==v.revision||!baseline.policyVersion||!Object.hasOwn(CLASS_ROLES_V2,classId)||!Number.isSafeInteger(level)||level<1||level>60||
   !actor.id.startsWith('QA_PLAYER_')||actor.level!==level||actor.team!=='players'||actor.role!==CLASS_ROLES_V2[classId]||(actor.classId!==classId&&actor.classId!==CLASS_NAMES_V2[classId])||
   !actor.tags?.includes('combat-v2-class-base-only')||!actor.tags.includes('combat-v2')||actor.tags.some(t=>t.includes('gear-base-resolved')||t.includes('affixes-applied')||t.includes('set-bonus'))||!actor.combatV2||actor.combatV2.equipmentEffects||actor.alchemyModifiers||(actor.effectGems?.length??0)>0||keys.some(k=>!finite(actor.stats[k])||actor.stats[k]<0))return fail('baseline_mismatch');
  const rawFocus=reviewEquipmentStatFocusQA(classId,actor.combatV2?.specializationId??null);
  const candidate=evidence[0],before=evidence.slice(1);
  if(before.length!==wornIds.length||before.some((e,i)=>e.view.instanceId!==wornIds[i]))return fail('custody_mismatch');
  if(evidence.some(e=>e.roll.version!==candidate.roll.version))return fail('mixed_roll_policy');
  const focus=rawFocus&&simplified?{...rawFocus,priorityStats:[...new Set(rawFocus.priorityStats.map(stat=>['haste','evasion','evasionPp'].includes(stat)?'speed': ['abilityDamagePct','forgeHealingPowerPct','healingPower'].includes(stat)?'abilityPower':stat))]}:rawFocus;
  if(candidate.view.location!=='inventory'&&candidate.view.location!=='equipment_pouch')return fail('candidate_not_available');
  for(const e of before)if(e.view.location!=='equipped'||instances[e.view.slot]!==e.view.instanceId||equipment[e.view.slot]!==e.view.itemId)return fail('custody_mismatch');
  const after=[...before.filter(e=>e.view.slot!==candidate.view.slot),candidate];
  // Validate both configurations and catalogue before even a blocked preview.
  configuration(before,classId,level);configuration(after,classId,level);
  for(const e of evidence){const contract=catalogue.lookup(e.roll.recipeId);if(!contract||coreDigest(contract)!==coreDigest(e.contract))return fail('catalogue_mismatch');}
  const member=(e:Evidence)=>({itemId:e.view.itemId,slot:e.view.slot,setId:e.view.setId,recipeCatalogueDigest:e.contract.catalogueDigest,templateCatalogueDigest:e.contract.templateCatalogueDigest});
  if(setReview&&simplified!==(setReview.audit.rollPolicy==='eq2-core-roll-candidate-v2'))return fail('set_roll_policy_mismatch');
  const impact=projectSetImpactQA(before.map(member),after.map(member),setReview?.audit);
  const setChanges=impact.sets.filter(s=>s.before!==s.after).map(({setId,before,after})=>({setId,before,after}));
  const setImpact={sets:impact.sets,pending:impact.pending,conditionalPending:impact.conditionalPending,blockingPending:impact.blockingPending,releaseEnabled:false as const};
  const statPolicy=simplified?'eq2-core-roll-candidate-v2' as const:'eq2-core-roll-candidate-v1' as const;
  if(!impact.canPreviewStatic&&!(simplified&&impact.canPreviewPermanent))return {revision:v.revision,selectedId:candidateId,focus,setChanges,setImpact,statPolicy,status:'set_effects_pending' as const,stats:[],effects:[],combatPowerDelta:null,released:false as const};
  const hasStatic=impact.beforeRules.length>0||impact.afterRules.length>0||impact.beforeSimplifiedRules.length>0||impact.afterSimplifiedRules.length>0;
  if(hasStatic&&!setReview)return fail('missing_set_review');
  const old=compile(actor,p,classId,level,before,catalogue,policy,impact.beforeRules,setReview?.ceilings,impact.beforeSimplifiedRules,simplified),next=compile(actor,p,classId,level,after,catalogue,policy,impact.afterRules,setReview?.ceilings,impact.afterSimplifiedRules,simplified);
  const stats=keys.filter(k=>!simplified||!['healingPower','evasion','haste','accuracy'].includes(k)).map(stat=>({stat,before:old.stats[stat],after:next.stats[stat],delta:round(next.stats[stat]-old.stats[stat])}));
  const ae=old.combatV2?.equipmentEffects??{},be=next.combatV2?.equipmentEffects??{};
  const internalEffects=([...new Set([...Object.keys(ae),...Object.keys(be)])] as (keyof typeof ae)[]).map(stat=>{const before=Number(ae[stat]??0),after=Number(be[stat]??0);return {stat,before,after,delta:round(after-before)};});
  // Consume canonical totals from the verified compiler; never reconstruct
  // a second copy of the skill, item or set contributions in UI projection.
  const totalsBefore=old.combatV2?.simplifiedStatTotalsQA,totalsAfter=next.combatV2?.simplifiedStatTotalsQA;
  if(simplified&&(!totalsBefore||!totalsAfter))return fail('missing_simplified_totals');
  const effectRow=(stat:string,a:number,b:number)=>({stat,before:a,after:b,delta:round(b-a)});
  const effects=simplified?[...internalEffects.filter(r=>['accuracyPp','penetrationPp','wardPp'].includes(r.stat)),effectRow('speed',totalsBefore!.speed,totalsAfter!.speed),effectRow('abilityPower',totalsBefore!.abilityPower,totalsAfter!.abilityPower)]:internalEffects;
  return {revision:v.revision,selectedId:candidateId,focus,setChanges,setImpact,statPolicy,status:impact.conditionalPending.length?'permanent_only_projection' as const:hasStatic?'static_set_candidate_projection' as const:'base_and_affix_projection' as const,stats,effects,combatPowerDelta:null,released:false as const};
 });
}

/** Trusted server-only read port. Implementations must read the active
 * preset and exact socket ledger under this SAME transaction and lock
 * order. Null means unavailable, never an empty tree or empty sockets.
 * Allocation and socket revisions are independent from save revision.
 * No HTTP payload or user-supplied verifier is accepted. */
export type CharacterStatSourcePortQA={
 read:(sql:StarterSqlTransaction,scope:Readonly<{accountId:string;characterId:string;saveRevision:number;classId:ClassIdV2;level:number;actorId:string;wornIds:readonly string[];equippedCompanionId:string|null}>)=>Promise<{
  saveRevision:number;
  choice?:{source:ChoicePlayerSource;verify:(digest:string,actor:CombatantDefinition)=>boolean}|null;
  gems?:SimplifiedCoreGemSourceQA|null;
  companion?:{source:SimplifiedCompanionSourceQA;verify:(digest:string,actor:CombatantDefinition,caps:{maxFinalHaste:number;maxEvasionPp:number})=>boolean}|null;
 }>;
};
/** Owner-locked current-build read, separate from replacement preview.
 * Optional trusted ports supply verified current stat gems and active tree;
 * absent sources and scoped effects remain explicitly excluded. */
export async function projectSaveCharacterStatsQA(db:StarterSqlDatabase,catalogue:CoreCatalogue,p:StarterPrincipal,key:string,baselineSource:SavedBaselineSource,policy:ServerAffixPolicyV2,setReview?:{audit:SetImpactAuditQA;ceilings:ApprovedSetPolicyV2['ceilings']},sourcePort?:CharacterStatSourcePortQA){
 if(process.env.NODE_ENV==='production'||!p.accountId.startsWith('QA_')||!p.characterId.startsWith('QA_')||typeof key!=='string'||key.length<32)return fail('disabled_scope');
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const v=await readSaveTrainingSnapshot(sql,p),c=obj(v.state.character),classId=c.classId as ClassIdV2,level=c.level as number;
  const equipment=c.equipment==null?{}:obj(c.equipment),instances=c.equipmentInstanceIds==null?{}:obj(c.equipmentInstanceIds);
  const occupied=[...new Set([...Object.keys(equipment),...Object.keys(instances)])].filter(s=>equipment[s]!=null||instances[s]!=null);
  if(occupied.some(s=>!slots.includes(s)||typeof equipment[s]!=='string'||!instance(instances[s])))return fail('legacy_or_invalid_equipment');
  const ids=occupied.map(s=>instances[s] as string);
  if(new Set(ids).size!==ids.length)return fail('duplicate_equipment');
  const worn=ids.length?await readExactEquipmentEvidenceQA(sql,p,v.state,ids,key):[];
  if(worn.length!==ids.length||worn.some((e,i)=>e.roll.version!=='eq2-core-roll-candidate-v2'||e.view.instanceId!==ids[i]||e.view.location!=='equipped'||instances[e.view.slot]!==e.view.instanceId||equipment[e.view.slot]!==e.view.itemId))return fail('custody_or_roll_policy');
  configuration(worn,classId,level);
  for(const e of worn){const contract=catalogue.lookup(e.roll.recipeId);if(!contract||coreDigest(contract)!==coreDigest(e.contract))return fail('catalogue_mismatch');}
  const base=savedBaselineQA(p,v.revision,c,classId,level,baselineSource,true).actor;
  const members=worn.map(e=>({itemId:e.view.itemId,slot:e.view.slot,setId:e.view.setId,recipeCatalogueDigest:e.contract.catalogueDigest,templateCatalogueDigest:e.contract.templateCatalogueDigest}));
  if(setReview&&setReview.audit.rollPolicy!=='eq2-core-roll-candidate-v2')return fail('set_roll_policy_mismatch');
  const impact=projectSetImpactQA(members,members,setReview?.audit);
  // Derived ONLY after exact owned copies, custody, recipe digests,
  // wear level, slots and hands are verified under the save lock.
  const reachedConditionalSets=impact.sets.flatMap(set=>set.milestones.filter(m=>m.afterReached&&m.conditionalOnly).map(m=>{
   const thresholdId=set.setId+':'+m.pieces;
   return {thresholdId,requiredPieces:m.pieces,wornCopies:worn.filter(e=>e.view.setId===set.setId).map(e=>({instanceId:e.view.instanceId,itemId:e.view.itemId,slot:e.view.slot,rollDigest:coreDigest(e.roll)})).sort((a,b)=>a.instanceId.localeCompare(b.instanceId)),privateDefinitionExists:hasPrivateConditionalDefinitionQA(thresholdId),mayExecute:false as const};
  }));
  const reactiveBody={accountId:p.accountId,characterId:p.characterId,revision:v.revision,rollPolicy:'eq2-core-roll-candidate-v2',recipeDigest:setReview?.audit.recipeDigest??null,templateDigest:setReview?.audit.templateDigest??null,reached:reachedConditionalSets,blocked:impact.blockingPending,releaseEnabled:false as const};
  const reactiveSetEvidence={...reactiveBody,digest:coreDigest(reactiveBody)};
  const equippedCompanionId=c.equippedCombatCompanionId??null;
  if(equippedCompanionId!==null&&(typeof equippedCompanionId!=='string'||!equippedCompanionId))return fail('invalid_companion_selection');
  const sourceScope=Object.freeze({...p,saveRevision:v.revision,classId,level,actorId:base.id,wornIds:Object.freeze([...ids].sort()),equippedCompanionId});
  const supplemental=sourcePort?await sourcePort.read(sql,sourceScope):undefined;
  if(sourcePort&&(!supplemental||supplemental.saveRevision!==v.revision))return fail('supplemental_revision');
  const choice=supplemental?.choice??undefined,gems=supplemental?.gems??undefined,companion=supplemental?.companion??undefined;
  if(companion&&companion.source.equippedCompanionId!==equippedCompanionId)return fail('companion_selection_mismatch');
  // Independent source ledger revisions are not conflated with save CAS.
  const excluded=['conditional_effects','temporary_effects','party_sync','choice_scoped_effects','effect_gem_triggers'];
  excluded.push(companion?'companion_active_assists':'companions');
  if(!choice)excluded.push('choice_nodes');
  if(!gems)excluded.push('gems');
  const common={version:'eq2-character-stat-preview-v2' as const,characterId:p.characterId,revision:v.revision,classId,level,
   coverage:'class_skills_exact_gear_static_sets_only' as const,excluded,
   supplemental:{choiceRevision:choice?.source.revision??null,gemRevision:gems?.revision??null,companionRevision:companion?.source.revision??null},
   pending:impact.pending,conditionalPending:impact.conditionalPending,reactiveSetEvidence,combatPower:null,releaseEnabled:false as const};
  if(!impact.canPreviewPermanent)return {...common,status:'set_effects_pending' as const,values:null,speedDetails:null,companionDetails:null};
  const equipped=compile(base,p,classId,level,worn,catalogue,policy,impact.beforeRules,setReview?.ceilings,impact.beforeSimplifiedRules,true,gems);
  const chosen=choice?projectSimplifiedChoiceStatsQA(equipped,sourceScope,choice.source,choice.verify):equipped;
  // Only permanent companion effects enter the ten-stat panel. The
  // appended assist itself is intentionally not valued as a stat.
  const projectedCompanion=companion?projectSimplifiedCompanionAssistQA(chosen,sourceScope,companion.source,
   {maxFinalHaste:policy.maxFinalHaste,maxEvasionPp:policy.maxAdvancedEffects?.evasionPp??0},companion.verify):undefined;
  const actor=projectedCompanion?.actor??chosen;
  // Apply shared final limits after choice allocations and companion bonuses.
  if(actor.stats.haste>policy.maxFinalHaste||actor.stats.critChance>policy.maxFinalCritChance||actor.stats.critMultiplier>policy.maxFinalCritMultiplier)return fail('supplemental_stat_cap');
  const e=actor.combatV2?.equipmentEffects;
  for(const k of ['evasionPp','wardPp','abilityDamagePct','forgeHealingPowerPct'] as const){
   const value=e?.[k]??0,max=policy.maxAdvancedEffects?.[k];
   if(value>0&&(!finite(max)||value>max+1e-9))return fail('supplemental_effect_cap');
  }
  const rating=reviewSimplifiedRatingInputsQA(actor),nominal=rating.sourceEvidence.nominalSpeed;
  const ce=projectedCompanion?.evidence;
  return {...common,status:'partial_projection' as const,values:{...rating.values,speed:nominal},
   companionDetails:ce?{companionId:ce.companionId,speedDelta:ce.speedDelta,defenseDelta:ce.defenseDelta}:null,
   speedDetails:{effective:simplifiedSpeedProjectionQA(nominal).haste,evasionPp:simplifiedSpeedProjectionQA(nominal).evasionPp}};
 });
}
