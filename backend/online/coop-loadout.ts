import {createHash} from 'node:crypto';
import {WARDLING_ID_V1} from '../src/shared/wardling-kit-v1';
import {CLASSES} from '../../apps/mobile/src/content/classes';
import {itemDef} from '../../apps/mobile/src/content/items';
import {noviceItemId,noviceSetFor} from '../../apps/mobile/src/content/novice-sets';
import {createCharacter,effectiveStats,newGame} from '../../apps/mobile/src/core/game';
import {characterPermanentMultipliers} from '../../apps/mobile/src/core/permanent-boosts';
import {EARLY_LEVEL_FULL_STRENGTH_LEVEL} from '../../apps/mobile/src/core/early-level-scaling';
import {combatPowerRating} from '../../apps/mobile/src/core/combat-power';
import type {ConfirmedTreeEffectsV2} from '../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import {projectConfirmedTreeEffectsV2} from '../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import {assertEquippedCopyCustody} from './equipped-copy-custody';
import {activeEquipmentBuildStats} from '../../apps/mobile/src/core/equipment-set-runtime';
import {canonicalGemMetaV1,equippedCanonicalSocketsV1} from '../../apps/mobile/src/core/gem-progression-v1';
import {summarizeGemLoadoutV1} from '../src/server/equipment/gems/gem-runtime-v1';
import {NATIVE_EFFECT_GEMS_ENABLED_V2,NATIVE_STAT_GEMS_ENABLED_V2} from '../../apps/mobile/src/content/gem-transition-v2';
import {projectNativeCoopEffectGemsV2} from './native-effect-coop-candidate-v2';
import type {ActivityLoadoutCategory,GameState,ClassId} from '../../apps/mobile/src/core/types';
import {activityBuildStateV1} from './activity-build-v1';
import {rebaseCombatCharacter,legacyCharacterLevelFromXp} from '../../apps/mobile/src/core/progression';
import {launchPlayer} from '../src/server/combat/content/launch-combat';
import type {AuthoritativeLoadoutRecord} from '../src/server/coop/loadout-snapshots';
import {deriveRole,evaluateRoleReadiness,type CapabilityTag} from '../src/server/coop/role-readiness';
import {normalizeCombatInput,ROOTBOUND_ROLE_REFERENCES} from '../src/server/coop/normalization';
import {companionOwned,assertCompanionCanAssist} from '../../apps/mobile/src/core/companion-runtime';
import {validateCompanionLoadout} from '../src/server/companions/policy';
import {dungeonConsumablePolicy} from '../src/server/coop/consumable-policy';
import type {LoadoutSkillsV2} from '../src/server/combat/skill-selection-contract';
import {compileServerSkillBuildV2} from '../src/server/combat/v2/skill-effects';
import {readEncounterTreeV2,encounterTreeAuthorityActiveV2} from './gameplay-tree-authority-v2';
import {GameplayError} from './gameplay';
import {assertPartyEventMitigationStatsV1,type PartyEventMitigationPolicyV1} from '../src/server/party/party-event-mitigation-v1';

export const ONLINE_COOP_BALANCE_VERSION='online-coop-loadout-v1';
export function onlineCoopConsumablePolicy(tier:number){return dungeonConsumablePolicy(tier);}
/** Converts the two existing stat units without changing solo gameplay. A complete,
 * unenhanced class novice outfit is the existing co-op kit's level-25 reference.
 * Actual equipped gear (including enhancements/gems) scales each matching stat.
 * This calibration state is never persisted or granted to an account. */
function referenceStats(classId:ClassId){
 const reference=createCharacter(newGame(0),classId,'Calibration');
 reference.character!.equipment=Object.fromEntries(noviceSetFor(classId).slots.map(slot=>[slot,noviceItemId(classId,slot)]));
 // Calibrate against the full class baseline. A fresh character is level 1, where early-level
 // scaling shrinks class base stats; measuring against that would inflate every loadout.
 reference.character!.level=EARLY_LEVEL_FULL_STRENGTH_LEVEL;
 return effectiveStats(reference);
}

/** Only call with a state loaded from online_game_states by the trusted server.
 * HTTP callers supply a selection/revision, never this state or its stats. */
export function deriveOnlineCoopLoadout(accountId:string,state:GameState,version:number,confirmedTree?:ConfirmedTreeEffectsV2,selectedSkills?:LoadoutSkillsV2,effectFamilies?:readonly string[],partyMitigationPolicy?:PartyEventMitigationPolicyV1):AuthoritativeLoadoutRecord{
 const character=state.character?rebaseCombatCharacter(state.character):null;if(!character)throw new Error('character_required');
 if(!Number.isSafeInteger(version)||version<1)throw new Error('invalid_game_version');
 if(confirmedTree&&Object.values(confirmedTree).some(value=>value!==0))assertEquippedCopyCustody(state);
 const definition=CLASSES.find(row=>row.id===character.classId);if(!definition)throw new Error('unknown_class');
 const role=deriveRole(character.classId);
 // Empty allocations keep the legacy calibration and publication hash exact.
 const treeEffects=confirmedTree&&Object.values(confirmedTree).some(value=>value!==0)?confirmedTree:undefined;
 const kit=launchPlayer(definition.name,25),reference=referenceStats(character.classId),actual=effectiveStats(state,treeEffects),combatScalingLevel=legacyCharacterLevelFromXp(character.xp),levelScale=combatScalingLevel/25;
 const partyEventMitigation=partyMitigationPolicy===undefined?undefined:{policy:partyMitigationPolicy,ward:Math.min(1,actual.ward),penetration:Math.min(1,actual.penetration)};
 if(partyEventMitigation)assertPartyEventMitigationStatsV1(partyEventMitigation);
 const bonus=activeEquipmentBuildStats(state),tree=projectConfirmedTreeEffectsV2(confirmedTree);
 const permanentDamageReduction=Math.max(0,1-characterPermanentMultipliers(state).incomingDamageMultiplier);
 // Ability Power is a marginal tree contribution, not a second application
 // of the equipment bonus already used by the legacy dungeon kit.
 const abilityDelta=treeEffects?actual.abilityDamage-effectiveStats(state).abilityDamage:0;
 const healingDelta=treeEffects?actual.healingPower-effectiveStats(state).healingPower:0;
 const legacyAbilityDamagePct=treeEffects?Math.max(0,Math.min(.5,bonus.abilityDamage+abilityDelta)):Math.min(.5,bonus.abilityDamage);
 // Native Ability Power must reach the frozen co-op output lane even without
 // a saved Stat Tree. Use the actual shared stat value once, never add it to
 // the legacy equipment bonus a second time.
 const abilityDamagePct=NATIVE_STAT_GEMS_ENABLED_V2?Math.max(0,Math.min(.5,actual.abilityDamage)):legacyAbilityDamagePct;
 const healingPowerBonus=NATIVE_STAT_GEMS_ENABLED_V2?actual.healingPower:bonus.healingPower+healingDelta;
 // These gems come from the server-loaded character's *equipped* sockets,
 // including unique forged copies. Never accept client-supplied gem effects.
 const equippedGemEntries=equippedCanonicalSocketsV1(state).flatMap(row=>[
  ...(row.statGemId?[{id:row.statGemId,rollPercent:row.statGemRollPercent}]:[]),
  ...(row.effectGemId?[{id:row.effectGemId,rollPercent:row.effectGemRollPercent}]:[]),
 ]);
 const sockets=equippedGemEntries.map(({id,rollPercent},index)=>{
  const meta=canonicalGemMetaV1(id);
  if(!meta)throw new Error('invalid_equipped_gem');
  // Omit absent legacy roll keys to keep existing published snapshot hashes
  // stable; runtime treats their original gem strength as exactly 100%.
  const gem={familyId:meta.familyId,grade:meta.grade,...(rollPercent===undefined?{}:{rollPercent})};
  return {equipmentItemId:'equipped_'+index,sockets:meta.kind==='stat'?{stat:gem}:{effect:gem}};
 });
 const legacyEffectGems=summarizeGemLoadoutV1(sockets).effects;
 const effectGems=NATIVE_EFFECT_GEMS_ENABLED_V2?projectNativeCoopEffectGemsV2(state,legacyEffectGems):legacyEffectGems;
 const legalEquipment=Boolean(character.equipment.weapon)&&Object.entries(character.equipment).every(([slot,id])=>{
  if(!id)return true;const item=itemDef(id);return item.type==='gear'&&item.slot===slot&&(!item.classRestriction||item.classRestriction===character.classId);
 });
 const capabilities:CapabilityTag[]=role==='tank'?['threat','defense']:role==='support'?['restore','mitigate','utility']:['damage'];
 const companionId=character.equippedCombatCompanionId;
 const companionPolicy=validateCompanionLoadout({classId:character.classId,companionId,ownedCompanionIds:state.account.unlockedCombatCompanionIds??[],combatMode:'dungeon'});
 if(!companionPolicy.ok)throw new Error(companionPolicy.reason);
 if(companionId)assertCompanionCanAssist(state,companionId);
 const combatCompanion=companionId?companionOwned(state)[companionId]:undefined;
 if(companionId&&!combatCompanion)throw new Error('missing_companion_progress');
 const rating=combatPowerRating(state,treeEffects);
 const record:AuthoritativeLoadoutRecord={accountId,characterId:character.id,classId:character.classId,loadoutId:'current',revision:version,characterLevel:character.level,combatPower:rating.total,...(rating.unadjustedTotal!==rating.total?{unadjustedCombatPower:rating.unadjustedTotal}:{}),combatScalingLevel,
  dungeonUnlocked:true,legalEquipment,capabilities,...(partyEventMitigation?{partyEventMitigation}:{}),abilities:structuredClone(kit.abilities),stats:{
   characterId:character.id,classId:character.classId,displayName:character.name,bodyPresentation:character.bodyPresentation??'male',level:character.level,
   ...(combatCompanion?{combatCompanion:{...structuredClone(combatCompanion),...(companionId===WARDLING_ID_V1?{wardlingKitV1:true as const}:{})}}:{}),
   maxHp:kit.stats.maxHp*actual.hp/reference.hp*levelScale,
   attackPower:kit.stats.attackPower*actual.attack/reference.attack*levelScale*(1+bonus.power),
   // The bonus is derived from the exact saved equipped copy. Apply only to
   // dungeon healing output; attack Power, consumables and basic strikes stay separate.
   healingPower:treeEffects?kit.stats.healingPower*actual.attack/reference.attack*levelScale*(1+bonus.potency)*Math.max(0,1+healingPowerBonus)+tree.healingFlat*levelScale:kit.stats.healingPower*actual.attack/reference.attack*levelScale*(1+bonus.potency)*(1+(NATIVE_STAT_GEMS_ENABLED_V2?healingPowerBonus:bonus.healingPower)),
   defense:kit.stats.defense*actual.defense/reference.defense*levelScale,
   accuracy:kit.stats.accuracy*actual.accuracy/reference.accuracy*levelScale,
   evasion:kit.stats.evasion*actual.evasion/reference.evasion*levelScale,
   critChance:kit.stats.critChance+(actual.critChance-reference.critChance),
   haste:Math.min(.50,kit.stats.haste+(actual.haste-reference.haste)),
   ...(permanentDamageReduction>0?{permanentDamageReduction}:{}),
   // Equipment Ability Damage (class-skill damage only); omitted at 0 so unchanged loadouts keep their hash.
   ...(abilityDamagePct>0?{abilityDamagePct}:{}),
   ...(actual.critMultiplier!==reference.critMultiplier?{critMultiplier:kit.stats.critMultiplier+(actual.critMultiplier-reference.critMultiplier)}:{}),
   ...(effectGems.length?{effectGems}:{}),
  }};
 if(!selectedSkills)return record;
 // Compile before normalization, at the verified visible level. The normalizer
 // then scales the same authored stats and abilities it will freeze in a run.
 // Companion assistance is added later by the snapshot adapter exactly once.
 let actor:ReturnType<typeof compileServerSkillBuildV2>;
 try{actor=compileServerSkillBuildV2(true,{
  actor:{...kit,id:character.id,level:character.level,stats:{...kit.stats,
   maxHp:record.stats.maxHp,attackPower:record.stats.attackPower,healingPower:record.stats.healingPower,
   defense:record.stats.defense,accuracy:record.stats.accuracy,evasion:record.stats.evasion,
   critChance:record.stats.critChance,critMultiplier:record.stats.critMultiplier??kit.stats.critMultiplier,haste:record.stats.haste},
   abilities:record.abilities},
  verified:{classId:character.classId,level:character.level,ownedInstanceIds:new Set()},
  selected:{...selectedSkills,equipment:{}},ownedItemsById:{},setsById:{},
 },true);}catch(error){
  if(error instanceof Error&&error.message==='combat_v2_not_available_in_live_edge_bundle')throw new GameplayError('coop_saved_skills_unavailable',409);
  throw error;
 }
 // Keystones are Gems 2.0 effects, so they ride only this compiled 2.0 lane:
 // a legacy record cannot execute them, and publishing them on one would
 // promise an effect the engine refuses. The caller decides whether the
 // keystone lane is live at all; here they are simply carried or not.
 const keystones=effectFamilies?.length?[...new Set(effectFamilies)].sort():undefined;
 return {...record,abilities:structuredClone(actor.abilities),...(keystones?{statTreeEffectFamilies:keystones}:{}),stats:{...record.stats,
  maxHp:actor.stats.maxHp,attackPower:actor.stats.attackPower,healingPower:actor.stats.healingPower,
  defense:actor.stats.defense,accuracy:actor.stats.accuracy,evasion:actor.stats.evasion,
  critChance:actor.stats.critChance,critMultiplier:actor.stats.critMultiplier,haste:Math.min(.50,actor.stats.haste),
  combatV2:structuredClone(actor.combatV2!)}};
}
/** Does this bundle carry the real skill compiler, or the isolation shim?
 *
 * The co-op bundle is built without a compact skill mode, so its compiler is a
 * shim that throws one known message whatever it is handed. A class-catalogue
 * check is not a sound proxy: the catalogue can be un-stubbed on its own, which
 * would report a compiler that is still a shim. Ask the compiler itself. */
export function coopSavedSkillCompilerAvailableV2():boolean{
 try{compileServerSkillBuildV2(true,undefined as never);}
 catch(error){return !(error instanceof Error&&error.message==='combat_v2_not_available_in_live_edge_bundle');}
 return true;
}
/** The only live co-op projection entry point. Saved choices and the game
 * revision come from one service-role read; callers never supply coefficients. */
export async function deriveOnlineCoopSavedLoadout(services:{rpc:<T>(name:string,args:Record<string,unknown>)=>Promise<T>;statTreeAuthorityFromMs?:number;coopSkillTreeAuthorityFromMs?:number;coopKeystoneAuthorityFromMs?:number},accountId:string,state:GameState,version:number,serverNow:number,
 /** The activity whose assigned build the character brings. Every dungeon entry point uses the default; a caller
  * that is not a dungeon passes null and the character comes as it stands. */
 activity:ActivityLoadoutCategory|null='dungeon',partyMitigationPolicy?:PartyEventMitigationPolicyV1){
 const treeActive=encounterTreeAuthorityActiveV2(services,serverNow);
 const skillsActive=encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:services.coopSkillTreeAuthorityFromMs},serverNow);
 if(skillsActive&&!treeActive)throw Error('coop_choice_skills_requires_tree_authority');
 const tree=treeActive?await readEncounterTreeV2(services,accountId,state,version,serverNow,skillsActive):undefined;
 // Keystones need both the saved tree they come from and the compiled 2.0
 // runtime that executes them, so they ride the co-op skill lane and carry
 // their own release window on top of it. Until that window opens the record
 // is published exactly as it is today, hash included.
 const keystonesActive=skillsActive&&encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:services.coopKeystoneAuthorityFromMs},serverNow);
 // Queue, ready check, rematch and the published echo all come through here, so they agree on the same build.
 const fighting=activity?activityBuildStateV1(state,activity).state:state;
 return deriveOnlineCoopLoadout(accountId,fighting,version,tree?.effects,skillsActive?tree?.skills:undefined,
  keystonesActive?tree?.effectFamilies:undefined,partyMitigationPolicy);
}
export function onlineCoopLoadoutHash(record:AuthoritativeLoadoutRecord):string{
 const canonical=(value:unknown):string=>Array.isArray(value)?'['+value.map(canonical).join(',')+']':value!==null&&typeof value==='object'?'{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical((value as Record<string,unknown>)[key])).join(',')+'}':JSON.stringify(value);
 // PostgreSQL jsonb reorders object keys. Publication hashes must survive that
 // round trip so the final commitment can revalidate the exact donor snapshot.
 // Match the JSON payload sent to PostgreSQL: optional undefined properties
 // disappear during transport and must not change a publication hash on reload.
 const payload={version:ONLINE_COOP_BALANCE_VERSION,record};
 return createHash('sha256').update(canonical(record.stats.combatV2?JSON.parse(JSON.stringify(payload)):payload)).digest('hex');
}

/** Entry-screen diagnostics include ineligible equipment; queue commitment still
 * uses resolveAndFreezeLoadout and checks the selected dungeon and revision. */
export function assessOnlineCoopLoadout(record:AuthoritativeLoadoutRecord,syncLevel=25){
 const role=deriveRole(record.classId),reference=ROOTBOUND_ROLE_REFERENCES[role];
 const normalized=normalizeCombatInput({...record.stats,level:record.combatScalingLevel??record.characterLevel,role},record.abilities,syncLevel,reference);
 const scale=normalized.effectiveLevel/reference.level;
 const primary=(role==='tank'?normalized.snapshot.defense/reference.defense:role==='support'?Math.max(normalized.snapshot.healingPower/reference.healingPower,normalized.snapshot.defense/reference.defense):normalized.snapshot.attackPower/reference.attackPower)/scale;
 const readiness=evaluateRoleReadiness(record.classId,primary,record.capabilities);
 if(!record.legalEquipment){readiness.ready=false;readiness.failures.push('illegal_equipment');}
 return {normalized,readiness};
}
