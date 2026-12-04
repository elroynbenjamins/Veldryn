import type {GameState} from '../../apps/mobile/src/core/types';
import {refreshQuests} from '../../apps/mobile/src/core/game';
import {QUESTS} from '../../apps/mobile/src/content/quests';
/** Server-only adapter. The caller must obtain evidence from the service-role
 * settled receipt query, never from a client or account-wide collection. */
export function applySettledIronwoodStoryReview(state:GameState,accountId:string,evidence:unknown):GameState{
 if(!state.character||!accountId||!evidence||typeof evidence!=='object'||Array.isArray(evidence))return state;
 const proof=evidence as Record<string,unknown>;
 if(proof.accountId!==accountId||proof.characterId!==state.character.id||proof.settled!==true)return state;
 const route='SCOUT_IRONWOOD',quest=QUESTS.find(q=>q.id==='QST_003');
 if(!quest||quest.kind!=='exploration'||quest.targetId!==route)return state;
 if(!['QST_001','QST_002'].every(id=>state.quests.some(q=>q.questId===id&&q.status==='claimed')))return state;
 if(state.character.level<(quest.requiredCharacterLevel??1))return state;
 const current=state.quests.find(q=>q.questId===quest.id);
 if(!current)return state;
 // No XP, wallet, item, or quest claim is issued here. The canonical quest
 // reducer remains the only claim path and retains its own reward settlement.
 const exploredRouteIds=[...new Set([...(state.exploredRouteIds??[]),route])];
 const unlockedMonsterIds=[...new Set([...state.unlockedMonsterIds,'IRONWOOD_WOLF'])];
 return refreshQuests({...state,exploredRouteIds,unlockedMonsterIds});
}
