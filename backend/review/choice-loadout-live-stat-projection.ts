/** Consume an authoritative frozen choice snapshot using the real shared
 * gameplay and rating formulas. This never equips gear, mutates a save or
 * accepts HTTP payloads. The live caller must load both rows under the lock.
 * Until skill/elemental/retaliation engines are wired, do not settle combat
 * from this partial compatibility projection. */
import {effectiveStats,fallenKnightPlayerSnapshot,sandTyrantPlayerSnapshot,frostWyrmPlayerSnapshot} from '../../apps/mobile/src/core/game';
import {combatPowerRating} from '../../apps/mobile/src/core/combat-power';
import {projectConfirmedTreeEffectsV2} from '../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import type {GameState,GearSlot} from '../../apps/mobile/src/core/types';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {compileVersionedChoiceNodesV2} from '../src/server/combat/v2/choice-progression-engine-authority';
import {lockedChoiceCombatLevelV2,type LockedChoiceGameV2,type LockedChoiceEncounterV2} from '../src/server/combat/v2/choice-loadout-sql-review';
import {projectCanonicalChoiceInventoryV2} from './choice-loadout-canonical-context';
const fail=(s:string):never=>{throw Error('choice_live_projection_'+s);};
function verifiedFrozenChoiceV2(game:LockedChoiceGameV2,snapshot:LockedChoiceEncounterV2,authenticatedAccountId:string){
 const {digest,...payload}=snapshot;
 if(enemyV2SnapshotDigest(payload)!==digest||snapshot.accountId!==authenticatedAccountId||snapshot.characterId!==game.character_id||snapshot.gameRevision!==game.revision)return fail('scope');
 const {selected}=snapshot,source=selected.source;
 if(source.accountId!==snapshot.accountId||source.characterId!==snapshot.characterId||selected.revision!==snapshot.buildRevision||source.revision!==snapshot.buildRevision+1)return fail('build_revision');
 const level=lockedChoiceCombatLevelV2(game,source.characterId,source.classId);
 if(source.level!==level)return fail('level');
 const effects=compileVersionedChoiceNodesV2(source.policyVersion,source.classId,level,source.selectedNodeIds);
 if(enemyV2SnapshotDigest(effects)!==enemyV2SnapshotDigest(selected.effects))return fail('effects');
 const inventory=projectCanonicalChoiceInventoryV2(game,{accountId:authenticatedAccountId,characterId:source.characterId,classId:source.classId,level});
 const state=game.state as GameState,c=state.character;
 if(!c||c.id!==source.characterId)return fail('character');
 // Never show a CP value for a different equipment build. Unmarked gear is
 // deliberately reported as a migration blocker rather than silently removed.
 for(const [slot,itemId] of Object.entries(c.equipment)){
  if(!itemId)continue;
  const marker=c.equipmentInstanceIds?.[slot as GearSlot];
  if(!marker||selected.selected.equipment[slot as GearSlot]!==marker||
   !inventory.exactCopies.some(copy=>copy.instanceId===marker&&copy.itemId===itemId&&copy.location==='equipped'))return fail('equipment_not_applied');
 }
 for(const [slot,marker] of Object.entries(selected.selected.equipment)){
  if(c.equipmentInstanceIds?.[slot as GearSlot]!==marker||!c.equipment[slot as GearSlot])return fail('equipment_not_applied');
 }
 return {state,effects};
}
export function projectFrozenChoiceGameplayV2(game:LockedChoiceGameV2,snapshot:LockedChoiceEncounterV2,authenticatedAccountId:string){
 const {state,effects}=verifiedFrozenChoiceV2(game,snapshot,authenticatedAccountId);
 const projected=projectConfirmedTreeEffectsV2(effects);
 return {reservationId:snapshot.reservationId,gameRevision:game.revision,buildRevision:snapshot.buildRevision,
  stats:effectiveStats(state,effects),combatPower:combatPowerRating(state,effects),combatChannels:projected,
  // These must be consumed by the actual encounter engine, not silently folded
  // into generic Attack or CP. No activation/settlement claim is made here.
  unboundEffects:['healingFlat','damageReduction','retaliation','elementalDamage','elementalResistance','selectedAbilities','talents','extras'] as const,
  releaseReady:false as const};
}

/** Candidate adapter for the actual three regional story-boss snapshot builders.
 * It consumes the same verified frozen allocation as the CP projection, without
 * altering equipment, mutating rewards or changing the existing boss engine.
 * A reservation issuer must still persist this exact snapshot under the account
 * lock before it may be used for production settlement. */
export function projectFrozenChoiceStoryBossV2(game:LockedChoiceGameV2,snapshot:LockedChoiceEncounterV2,authenticatedAccountId:string,bossId:'FALLEN_KNIGHT'|'BOSS_002'|'BOSS_003',tonic?:Parameters<typeof sandTyrantPlayerSnapshot>[1]){
 const {state,effects}=verifiedFrozenChoiceV2(game,snapshot,authenticatedAccountId);
 const player=bossId==='FALLEN_KNIGHT'?fallenKnightPlayerSnapshot(state,tonic,undefined,effects):
  bossId==='BOSS_002'?sandTyrantPlayerSnapshot(state,tonic,effects):
  bossId==='BOSS_003'?frostWyrmPlayerSnapshot(state,tonic,effects):fail('unknown_story_boss');
 return {bossId,reservationId:snapshot.reservationId,gameRevision:game.revision,buildRevision:snapshot.buildRevision,choiceDigest:snapshot.digest,player,
  // This engine still has a fixed class kit and no typed damage channels.
  unboundEffects:['healingFlat','retaliation','elementalDamage','elementalResistance','penetration','guardAbilityPower','selectedAbilities','talents','extras'] as const,
  releaseReady:false as const};
}
