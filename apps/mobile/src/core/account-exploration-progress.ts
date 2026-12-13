import type {GameState,SkillState} from './types';
import {accountExplorationLevelFromXp,accountExplorationProgressWithinLevel,progressWithinLevel} from './progression';
/** Read-only mirror of the authoritative account_exploration_v1 row.
 * Only the locked migration and Scouting settlement writers may install it.
 * Never derive this marker by summing character XP on client load. */
export type AccountExplorationProgressV1={version:1;accountId:string;xp:number;retainedSlots:number};
export function normalizeAccountExplorationProgress(value:unknown):AccountExplorationProgressV1|undefined{
 if(!value||typeof value!=='object')return;
 const v=value as Partial<AccountExplorationProgressV1>;
 if(v.version!==1||typeof v.accountId!=='string'||!v.accountId||v.accountId.length>128||
  typeof v.xp!=='number'||!Number.isSafeInteger(v.xp)||v.xp<0||
  typeof v.retainedSlots!=='number'||!Number.isInteger(v.retainedSlots)||v.retainedSlots<1||v.retainedSlots>5)return;
 return {version:1,accountId:v.accountId,xp:v.xp,retainedSlots:v.retainedSlots};
}
export function accountExplorationProgress(state:Pick<GameState,'account'>){
 const p=normalizeAccountExplorationProgress(state.account.explorationProgress);
 return p&&state.account.longTermAccountScopeId===p.accountId?p:undefined;
}
/** Legacy skills remain untouched, including on parked characters. */
export function explorationSkillView(state:Pick<GameState,'account'|'skills'>):SkillState{
 const p=accountExplorationProgress(state);
 return p?{skillId:'exploration',xp:p.xp,level:accountExplorationLevelFromXp(p.xp)}:
  state.skills.find(s=>s.skillId==='exploration')??{skillId:'exploration',xp:0,level:1};
}
export function projectExplorationSkillRows(state:Pick<GameState,'account'|'skills'>):SkillState[]{
 const p=accountExplorationProgress(state);
 return p?state.skills.map(s=>s.skillId==='exploration'?explorationSkillView(state):s):state.skills;
}

/** A claim uses the rate frozen at its previous settlement boundary, not a
 * newly earned account level for time already elapsed. On the next boundary
 * the server captures the latest shared level. Legacy accounts are unaffected. */
export function gatheringActivityKind(kind:unknown){
 return kind==='mining'||kind==='woodcutting'||kind==='fishing'||kind==='herbalism';
}
export function normalizeExplorationGatheringLevel(value:unknown){
 return typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=100?value:undefined;
}
export function explorationGatheringLevel(state:Pick<GameState,'account'|'skills'|'activity'>){
 if(accountExplorationProgress(state)&&gatheringActivityKind(state.activity?.kind)){
  // Old saves lacking a capture must use the historical character rate,
  // never retroactively apply the account's latest boost.
  return normalizeExplorationGatheringLevel(state.activity?.explorationGatheringLevel)
   ??normalizeExplorationGatheringLevel(state.skills.find(s=>s.skillId==='exploration')?.level)??1;
 }
 return explorationSkillView(state).level;
}
export function nextExplorationGatheringLevel(state:Pick<GameState,'account'|'skills'>){
 return accountExplorationProgress(state)?explorationSkillView(state).level:undefined;
}

/** Shared progress bar must use the same curve as the displayed account level. */
export function explorationSkillProgressWithinLevel(state:Pick<GameState,'account'|'skills'>){
 const s=explorationSkillView(state);
 return accountExplorationProgress(state)?accountExplorationProgressWithinLevel(s.xp,s.level):progressWithinLevel(s.xp,s.level);
}
