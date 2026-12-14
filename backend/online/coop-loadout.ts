import {createHash} from 'node:crypto';
import {CLASSES} from '../../apps/mobile/src/content/classes';
import {itemDef} from '../../apps/mobile/src/content/items';
import {noviceItemId,noviceSetFor} from '../../apps/mobile/src/content/novice-sets';
import {createCharacter,effectiveStats,newGame} from '../../apps/mobile/src/core/game';
import {EARLY_LEVEL_FULL_STRENGTH_LEVEL} from '../../apps/mobile/src/core/early-level-scaling';
import {combatPowerRating} from '../../apps/mobile/src/core/combat-power';
import type {ConfirmedTreeEffectsV2} from '../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import {projectConfirmedTreeEffectsV2} from '../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import {assertEquippedCopyCustody} from './equipped-copy-custody';
import {activeEquipmentBuildStats} from '../../apps/mobile/src/core/equipment-set-runtime';
import {canonicalGemMetaV1,equippedCanonicalSocketsV1} from '../../apps/mobile/src/core/gem-progression-v1';
import {summarizeGemLoadoutV1} from '../src/server/equipment/gems/gem-runtime-v1';
import type {GameState,ClassId} from '../../apps/mobile/src/core/types';
import {rebaseCombatCharacter,legacyCharacterLevelFromXp} from '../../apps/mobile/src/core/progression';
import {launchPlayer} from '../src/server/combat/content/launch-combat';
import type {AuthoritativeLoadoutRecord} from '../src/server/coop/loadout-snapshots';
import {deriveRole,evaluateRoleReadiness,type CapabilityTag} from '../src/server/coop/role-readiness';
import {normalizeCombatInput,ROOTBOUND_ROLE_REFERENCES} from '../src/server/coop/normalization';
import {companionOwned,assertCompanionIdle} from '../../apps/mobile/src/core/companion-runtime';
import {validateCompanionLoadout} from '../src/server/companions/policy';
import {dungeonConsumablePolicy} from '../src/server/coop/consumable-policy';
import type {LoadoutSkillsV2} from '../src/server/combat/skill-selection-contract';
// skill-effects re-exports the compiler but also imports engine-v2-review, so
// importing it here dragged the draft encounter engine toward the co-op
// bundle and the release boundary had to shim the whole module out. The
// authored compiler itself is pure; take it from its own module, exactly as
// gameplay-tree-authority-v2.ts does.
import {compileServerSkillBuildV2} from '../src/server/combat/v2/skill-build-compiler';
import {readEncounterTreeV2,encounterTreeAuthorityActiveV2} from './gameplay-tree-authority-v2';
import {GameplayError} from './gameplay';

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
export function deriveOnlineCoopLoadout(accountId:string,state:GameState,version:number,confirmedTree?:ConfirmedTreeEffectsV2,selectedSkills?:LoadoutSkillsV2):AuthoritativeLoadoutRecord{
 const character=state.character?rebaseCombatCharacter(state.character):null;if(!character)throw new Error('character_required');
 if(!Number.isSafeInteger(version)||version<1)throw new Error('invalid_game_version');
 if(confirmedTree&&Object.values(confirmedTree).some(value=>value!==0))assertEquippedCopyCustody(state);
 const definition=CLASSES.find(row=>row.id===character.classId);if(!definition)throw new Error('unknown_class');
 const role=deriveRole(character.classId);
 // Empty allocations keep the legacy calibration and publication hash exact.
 const treeEffects=confirmedTree&&Object.values(confirmedTree).some(value=>value!==0)?confirmedTree:undefined;
 const kit=launchPlayer(definition.name,25),reference=referenceStats(character.classId),actual=effectiveStats(state,treeEffects),combatScalingLevel=legacyCharacterLevelFromXp(character.xp),levelScale=combatScalingLevel/25;
 const bonus=activeEquipmentBuildStats(state),tree=projectConfirmedTreeEffectsV2(confirmedTree);
 // Ability Power is a marginal tree contribution, not a second application
 // of the equipment bonus already used by the legacy dungeon kit.
 const abilityDelta=treeEffects?actual.abilityDamage-effectiveStats(state).abilityDamage:0;
 const healingDelta=treeEffects?actual.healingPower-effectiveStats(state).healingPower:0;
 const abilityDamagePct=treeEffects?Math.max(0,Math.min(.5,bonus.abilityDamage+abilityDelta)):Math.min(.5,bonus.abilityDamage);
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
 const effectGems=summarizeGemLoadoutV1(sockets).effects;
 const legalEquipment=Boolean(character.equipment.weapon)&&Object.entries(character.equipment).every(([slot,id])=>{
  if(!id)return true;const item=itemDef(id);return item.type==='gear'&&item.slot===slot&&(!item.classRestriction||item.classRestriction===character.classId);
 });
 const capabilities:CapabilityTag[]=role==='tank'?['threat','defense']:role==='support'?['restore','mitigate','utility']:['damage'];
 const companionId=character.equippedCombatCompanionId;
 const companionPolicy=validateCompanionLoadout({classId:character.classId,companionId,ownedCompanionIds:state.account.unlockedCombatCompanionIds??[],combatMode:'dungeon'});
 if(!companionPolicy.ok)throw new Error(companionPolicy.reason);
 if(companionId)assertCompanionIdle(state,companionId,{allowActiveTrial:true});
 const combatCompanion=companionId?companionOwned(state)[companionId]:undefined;
 if(companionId&&!combatCompanion)throw new Error('missing_companion_progress');
 const record:AuthoritativeLoadoutRecord={accountId,characterId:character.id,classId:character.classId,loadoutId:'current',revision:version,characterLevel:character.level,combatPower:combatPowerRating(state,treeEffects).total,combatScalingLevel,
  dungeonUnlocked:true,legalEquipment,capabilities,abilities:structuredClone(kit.abilities),stats:{
   characterId:character.id,classId:character.classId,displayName:character.name,bodyPresentation:character.bodyPresentation??'male',level:character.level,
   ...(combatCompanion?{combatCompanion:structuredClone(combatCompanion)}:{}),
   maxHp:kit.stats.maxHp*actual.hp/reference.hp*levelScale,
   attackPower:kit.stats.attackPower*actual.attack/reference.attack*levelScale*(1+bonus.power),
   // The bonus is derived from the exact saved equipped copy. Apply only to
   // dungeon healing output; attack Power, consumables and basic strikes stay separate.
   healingPower:treeEffects?kit.stats.healingPower*actual.attack/reference.attack*levelScale*(1+bonus.potency)*Math.max(0,1+bonus.healingPower+healingDelta)+tree.healingFlat*levelScale:kit.stats.healingPower*actual.attack/reference.attack*levelScale*(1+bonus.potency)*(1+bonus.healingPower),
   defense:kit.stats.defense*actual.defense/reference.defense*levelScale,
   accuracy:kit.stats.accuracy*actual.accuracy/reference.accuracy*levelScale,
   evasion:kit.stats.evasion*actual.evasion/reference.evasion*levelScale,
   critChance:kit.stats.critChance+(actual.critChance-reference.critChance),
   haste:kit.stats.haste+(actual.haste-reference.haste),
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
 return {...record,abilities:structuredClone(actor.abilities),stats:{...record.stats,
  maxHp:actor.stats.maxHp,attackPower:actor.stats.attackPower,healingPower:actor.stats.healingPower,
  defense:actor.stats.defense,accuracy:actor.stats.accuracy,evasion:actor.stats.evasion,
  critChance:actor.stats.critChance,critMultiplier:actor.stats.critMultiplier,haste:actor.stats.haste,
  combatV2:structuredClone(actor.combatV2!)}};
}
/** Does this bundle carry the real skill compiler, or the isolation shim?
 *
 * The co-op bundle now builds with the real compiler, but a bundle built
 * without it still serves a shim that throws one known message whatever it is
 * handed, so this probe stays: it is what keeps COOP_SKILL_TREE_AUTHORITY from
 * arming against such a build. A class-catalogue check is not a sound proxy,
 * since the catalogue can be un-stubbed on its own and would then report a
 * compiler that is still a shim. Ask the compiler itself. */
export function coopSavedSkillCompilerAvailableV2():boolean{
 try{compileServerSkillBuildV2(true,undefined as never);}
 catch(error){return !(error instanceof Error&&error.message==='combat_v2_not_available_in_live_edge_bundle');}
 return true;
}
/** The only live co-op projection entry point. Saved choices and the game
 * revision come from one service-role read; callers never supply coefficients. */
/** Sentinel for a saved build the reader rejected, as opposed to no build. */
const INVALID_SAVED_BUILD=Symbol('coop_invalid_saved_build') as unknown as Awaited<ReturnType<typeof readEncounterTreeV2>>;
/** The reasons gameplay treats as "this saved build needs reviewing", rather
 * than as a server fault. Kept in step with edge.ts's own buildInvalid test. */
const SAVED_BUILD_INVALID=/^choice_stats_(skill_selection(?:_|$)|skill_read_scope$|skill_character_level_mismatch$|budget_or_class$|node_identity$|disconnected_nodes$|invalid_stat$)/;
async function readSavedTreeForCoop(services:Parameters<typeof readEncounterTreeV2>[0],accountId:string,state:GameState,version:number,serverNow:number,includeSkills:boolean){
 try{return await readEncounterTreeV2(services,accountId,state,version,serverNow,includeSkills);}
 catch(error){
  if(error instanceof Error&&SAVED_BUILD_INVALID.test(error.message))return INVALID_SAVED_BUILD;
  throw error;
 }
}
export async function deriveOnlineCoopSavedLoadout(services:{rpc:<T>(name:string,args:Record<string,unknown>)=>Promise<T>;statTreeAuthorityFromMs?:number;coopSkillTreeAuthorityFromMs?:number},accountId:string,state:GameState,version:number,serverNow:number){
 const treeActive=encounterTreeAuthorityActiveV2(services,serverNow);
 const skillsActive=encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:services.coopSkillTreeAuthorityFromMs},serverNow);
 if(skillsActive&&!treeActive)throw Error('coop_choice_skills_requires_tree_authority');
 let tree=treeActive?await readSavedTreeForCoop(services,accountId,state,version,serverNow,skillsActive):undefined;
 // A saved build can go stale against its own character: level up without
 // re-saving and the relational character level no longer matches the
 // XP-derived one. readEncounterTreeV2 throws choice_stats_* for that, and
 // gameplay catches the same family and answers "Review Stats & Skills".
 // Co-op had no equivalent, so the throw escaped as a 503 on the dungeon
 // list. Fall back to the stat tree alone: entry keeps working, and the
 // player's skills simply are not applied until they re-save.
 let skills=skillsActive?tree?.skills:undefined;
 if(skillsActive&&tree===INVALID_SAVED_BUILD){
  tree=treeActive?await readSavedTreeForCoop(services,accountId,state,version,serverNow,false):undefined;
  skills=undefined;
 }
 if(tree===INVALID_SAVED_BUILD)tree=undefined;
 return deriveOnlineCoopLoadout(accountId,state,version,tree?.effects,skills);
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
