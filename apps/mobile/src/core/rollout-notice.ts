import type {GameState} from './types';
import type {ScoutingRolloutNotice} from '../../../../backend/src/server/exploration/scouting-types';
import {ROLLOUT_NOTICE_MS} from './rollout-settlement-policy';
export type RolloutNotice=Omit<ScoutingRolloutNotice,'id'|'settledAt'>;
/** Everything the 2.0.7 update paid out early: scouting camps (told by the server) and older expeditions (kept in the save). */
export function rolloutNotice(state:Pick<GameState,'account'>,camps:ScoutingRolloutNotice|undefined,nowMs:number):RolloutNotice|undefined{
 const total:RolloutNotice={count:camps?.count??0,gold:camps?.gold??0,essence:camps?.essence??0,explorationXp:camps?.explorationXp??0,materials:[]};
 const materials=new Map((camps?.materials??[]).map(row=>[row.itemId,row.quantity]));
 for(const id of state.account.companionRolloutSettledIds??[]){
  const row=(state.account.companionAssignments??[]).find(a=>a.assignmentId===id),claimedAt=Date.parse(row?.claimedAt??'');
  if(!row?.rewardSnapshot||!Number.isFinite(claimedAt)||nowMs-claimedAt>=ROLLOUT_NOTICE_MS)continue;
  total.count++;total.gold+=row.rewardSnapshot.gold;total.essence+=row.rewardSnapshot.companionEssence;
  for(const [itemId,quantity] of Object.entries(row.rewardSnapshot.materials??{}))materials.set(itemId,(materials.get(itemId)??0)+quantity);
 }
 total.materials=[...materials].map(([itemId,quantity])=>({itemId,quantity}));
 return total.count?total:undefined;
}
