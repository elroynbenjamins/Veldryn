/** Review-only starter handoff. State must be the current server-confirmed
 * gameplay snapshot, not an optimistic command result or a local preview. */
import type {GameState} from './types';
import {starterCombatCompanionChoicePending} from './combat-companions';
import {combatCompanionDef} from '../content/combat-companions';
export type StarterHandoffScope={accountId:string;characterId:string};
export type StarterHandoffReview={kind:'hidden'}|{kind:'choose'}|{kind:'introduce';companionId:string;equipped:boolean};
const starterIds=new Set(['UNIT_001','UNIT_002','UNIT_003']);
export function starterHandoffReview(input:{enabled:boolean;scope:StarterHandoffScope;state:GameState;introAcknowledged:boolean;scoutingStarted:boolean}):StarterHandoffReview{
 const {enabled,scope,state}=input;
 if(!enabled||!scope.accountId||!scope.characterId||state.account.longTermAccountScopeId!==scope.accountId||state.character?.id!==scope.characterId)return {kind:'hidden'};
 // Offer recruitment immediately after the first two claims, even if the next
 // quest is still locked or its route was previously discovered.
 if(!['QST_001','QST_002'].every(id=>state.quests.some(q=>q.questId===id&&q.status==='claimed')))return {kind:'hidden'};
 const story=state.quests.find(q=>q.questId==='QST_003');
 if(!story)return {kind:'hidden'};
 const owned=state.account.unlockedCombatCompanionIds??[];
 const chosen=state.account.starterCombatCompanionId;
 if(!chosen&&!owned.some(id=>starterIds.has(id))&&starterCombatCompanionChoicePending(state,true))return {kind:'choose'};
 if(story.status!=='active'||input.scoutingStarted||input.introAcknowledged||!chosen||!starterIds.has(chosen)||!owned.includes(chosen)||!combatCompanionDef(chosen))return {kind:'hidden'};
 return {kind:'introduce',companionId:chosen,equipped:state.character.equippedCombatCompanionId===chosen};
}

/** Bind only an authenticated, matching persisted game snapshot to World. */
export function confirmedWorldScoutingState(input:{enabled:boolean;accountId?:string;visibleCharacterId?:string;visibleAccountId?:string;snapshot?:{accountId:string;state:GameState}|null}){
 const {enabled,accountId,visibleCharacterId,visibleAccountId,snapshot}=input;
 if(!enabled||!accountId||!visibleCharacterId||visibleAccountId!==accountId||snapshot?.accountId!==accountId||snapshot.state.account.longTermAccountScopeId!==accountId||snapshot.state.character?.id!==visibleCharacterId)return undefined;
 return snapshot.state;
}
