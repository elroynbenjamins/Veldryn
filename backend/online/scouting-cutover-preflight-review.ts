/** Read-only cutover rehearsal on trusted, persisted account saves.
 * No migration, deletion, reset, reward issuance or queue cancellation occurs. */
import type {GameState} from '../../apps/mobile/src/core/types';
import {captureLegacyScoutingRoster} from '../../apps/mobile/src/core/exploration-scouting-cutover-review';
import {migrateAccountExploration,unlockedCharacterSlots2Review,characterSlotSkillTotal2Review} from '../../apps/mobile/src/core/exploration-account-review';
import {unlockedCharacterSlots} from '../../apps/mobile/src/core/account-roster';
export function scoutingCutoverPreflightReview(accountId:string,state:GameState,nowMs:number){
 if(!state.character||!accountId||state.account.longTermAccountScopeId&&state.account.longTermAccountScopeId!==accountId)throw Error('owner_mismatch');
 const roster=[{character:state.character,skills:state.skills,activity:state.activity},...(state.otherCharacters??[])];
 if(roster.length>5||new Set(roster.map(row=>row.character.id)).size!==roster.length)throw Error('invalid_roster');
 const blockers:string[]=[];
 for(const row of roster){
  const exploration=row.skills.filter(s=>s.skillId==='exploration');
  if(exploration.length>1||exploration.some(s=>!Number.isSafeInteger(s.xp)||s.xp<0))throw Error('invalid_exploration_snapshot');
  if(row.activity?.kind==='exploration')blockers.push('legacy_foreground:'+row.character.id);
  if((row.character.activityQueue??[]).some(a=>a.kind==='exploration'))blockers.push('legacy_queue:'+row.character.id);
 }
 const legacy=state.account.companionAssignments??[];
 if(new Set(legacy.map(a=>a.assignmentId)).size!==legacy.length)throw Error('duplicate_legacy_assignment');
 for(const a of legacy)if(a.status!=='claimed'&&a.status!=='cancelled')blockers.push('legacy_report:'+a.assignmentId);
 const captured=captureLegacyScoutingRoster(accountId,state,nowMs),account=migrateAccountExploration(accountId,captured,state);
 const slotsBefore=unlockedCharacterSlots(state),slotsAfter=unlockedCharacterSlots2Review(state,account);
 if(slotsAfter<slotsBefore)blockers.push('slot_regression');
 return {account,characters:captured,slotsBefore,slotsAfter,skillTotalAfter:characterSlotSkillTotal2Review(state,account),blockers,readyForCutover:!blockers.length};
}
