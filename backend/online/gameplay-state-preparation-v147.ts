/** Shared canonical gameplay load projection. REST reads retain their
 * existing best-effort behavior. Transactional reads fail closed. */
import {applySettledIronwoodStoryReview} from './scouting-ironwood-story-review';
import {reconcileAccountProfileIcon} from '../../apps/mobile/src/core/profile-icons';
import {withVerifiedUltraLuxeGrants} from '../../apps/mobile/src/core/ultra-luxe-grants';
import {newGame,refreshQuests} from '../../apps/mobile/src/core/game';
import {accountExplorationProgress} from '../../apps/mobile/src/core/account-exploration-progress';
import {WINTER_HEARTH_GUILD_RELEASED} from '../../apps/mobile/src/core/release-flags';
import {validateWinterHearthBonusWindows,validateFrostfallRedeemWindow} from '../../apps/mobile/src/core/winter-hearth-bonus-windows';
import {rebaseCombatGameState} from '../../apps/mobile/src/core/progression';
import {ensurePersonalSeasonalState} from '../../apps/mobile/src/core/personal-seasonal-state';
import {snapshotEarnedLegacySeasonalClaims} from '../../apps/mobile/src/core/legacy-seasonal-claim';
import {restoreCumulativeMonsterUnlocks} from '../../apps/mobile/src/core/world-navigation';
import {canonicalUltraLuxeCollection} from '../../apps/mobile/src/core/ultra-luxe-full-set-command';
import type {GameState} from '../../apps/mobile/src/core/types';

export interface LoadedGame {frostfallRedeemWindow?:unknown;ultraLuxeCollectionIds?:unknown;state:GameState|null;version:number;serverNow:number;characterId:string|null;walletGold:number|null;guildMember:boolean;liveEvent?:GameState['account']['liveEvent'];communityProgress:Record<string,number>}
export async function prepareGameplayStateV147(input:{
 loaded:LoadedGame;accountId:string;adminQa:boolean;privateGrants:boolean;forCommand:boolean;
 strictTransaction?:boolean;
 services:{scoutingIronwoodStoryAuthority?:boolean;rpc:<T>(name:string,args:Record<string,unknown>)=>Promise<T>};
}){
 const {loaded,accountId,adminQa,privateGrants,forCommand,strictTransaction,services}=input;
  // A stored legacy claim must be frozen using trusted server data BEFORE the
  // old account projection is migrated to the currently active character.
  if(privateGrants&&!Array.isArray(loaded.ultraLuxeCollectionIds))throw new Error('ultra_luxe_grant_projection_missing');
  // Grant authority is independent of the combined-equip command kill switch.
  // Never strip already-owned cosmetics or truncate the SQL CAS grant set
  // when pausing only the full-set command. Unknown/duplicate rows fail closed.
  const trustedCollectionIds=privateGrants?(loaded.ultraLuxeCollectionIds as unknown[]).map(id=>{
   const canonicalId=canonicalUltraLuxeCollection(id);
   if(!canonicalId||canonicalId!==id)throw Error('ultra_luxe_grant_projection_invalid');
   return canonicalId;
  }).sort():[];
  if(new Set(trustedCollectionIds).size!==trustedCollectionIds.length)throw Error('ultra_luxe_grant_projection_invalid');
  const storedState=rebaseCombatGameState(privateGrants?withVerifiedUltraLuxeGrants(loaded.state??newGame(loaded.serverNow),trustedCollectionIds,true,true):loaded.state??newGame(loaded.serverNow));
  const trustedState=forCommand
    ?snapshotEarnedLegacySeasonalClaims(storedState,loaded.serverNow)
    :storedState;
  let state=reconcileAccountProfileIcon(restoreCumulativeMonsterUnlocks(ensurePersonalSeasonalState(trustedState)));
  if(services.scoutingIronwoodStoryAuthority===true&&!adminQa&&loaded.state&&state.character&&loaded.characterId===state.character.id){
   const evidence=await services.rpc<unknown>('scouting_ironwood_story_evidence_review_v1',{p_account_id:accountId,p_character_id:state.character.id});
   state=applySettledIronwoodStoryReview(state,accountId,evidence);
  }
  state.account.longTermAccountScopeId=accountId;
  // Re-evaluate the starter quest on trusted reads and commands, including returning players.
  if(!adminQa&&loaded.state&&state.character&&loaded.characterId===state.character.id&&accountExplorationProgress(state)&&state.quests.some(q=>q.questId==='QST_003'&&(q.status==='active'||q.status==='locked')))state=refreshQuests(state);
  state.account.guildMember=loaded.guildMember;
  // Retain an already-ended event's server-issued timestamps for one-time
  // post-grace settlements. Never retain an event still in progress if the
  // authoritative schedule removed/disabled it early.
  const previousEvent=state.account.liveEvent;
  state.account.liveEvent=loaded.liveEvent??(previousEvent?.enabled&&loaded.serverNow>=previousEvent.endsAtMs?previousEvent:undefined);
  state.account.eventCommunityProgressById=loaded.communityProgress;
  if(state.character&&loaded.walletGold!==null)state.character.gold=loaded.walletGold;
  // Authoritative Guild Skill bonuses for this one resolution. Always reset so a
  // player who left a guild keeps no stale effects; best-effort so an
  // unavailable projection never blocks a gameplay command. Zero while skills
  // are unreleased, so this is a no-op until the database owner releases them.
  state.guildSkillEffects=undefined;
  // The two account-scoped projections are independent; fail closed individually.
  state.winterHearthBonusWindows=undefined;
  // Load the account-wide promotion with the authoritative save, including expired
  // history for offline settlement. Never trust a stale saved projection. Invalid
  // server data aborts the settlement instead of silently consuming boosted time.
  state.frostfallRedeemWindow=validateFrostfallRedeemWindow(loaded.frostfallRedeemWindow===undefined?null:loaded.frostfallRedeemWindow);
  if(state.account.guildMember){
   if(strictTransaction){
    // No concurrent statements or swallowing failed SQL on this connection.
    state.guildSkillEffects=await services.rpc('guild_skill_effects_server_v1',{p_account_id:accountId});
    if(WINTER_HEARTH_GUILD_RELEASED){
     const windows=await services.rpc<unknown>('winter_hearth_2026_bonus_windows_server_v1',{p_account_id:accountId});
     state.winterHearthBonusWindows=validateWinterHearthBonusWindows(windows);
    }
   }else{
   await Promise.all([
    (async()=>{try{state.guildSkillEffects=await services.rpc('guild_skill_effects_server_v1',{p_account_id:accountId});}catch{/* no bonus this resolution */}})(),
    (async()=>{if(WINTER_HEARTH_GUILD_RELEASED){try{
     const windows=await services.rpc<unknown>('winter_hearth_2026_bonus_windows_server_v1',{p_account_id:accountId});
     state.winterHearthBonusWindows=validateWinterHearthBonusWindows(windows);
    }catch{/* Fail closed: no unverified XP or gathering-speed bonus. */}}})(),
   ]);
   }
  }
 return {state,trustedCollectionIds};
}
