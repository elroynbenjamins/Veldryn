/** Common-clock roster traversal guard, not a second reward engine.
 * Unknown shared inputs fail closed between canonical per-character claims. */
import type {GameState} from '../../apps/mobile/src/core/types';
import {projectCharacter} from '../../apps/mobile/src/core/account-roster';
import {settleOutOfCombatRecovery} from '../../apps/mobile/src/core/game';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {assertGatheringSharedInputsV168} from './world-boss-roster-reward-proof-v168';
import {assertNativeSharedInputsV169} from './world-boss-roster-native-proof-v169';
import {assertQueueSharedInputsV170,type RosterRewardProofV170} from './world-boss-roster-queue-proof-v170';
import {assertSwitchLanePreservedV164} from './world-boss-roster-switch-v164';
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const digest=(v:unknown)=>enemyV2SnapshotDigest(v??null);
const LOCAL=new Set(['character','inventory','overflow','activity','outOfCombatSinceMs','outOfCombatRegenRemainder','currentRegionId','quests','unlockedMonsterIds','exploredRouteIds','defeatedBossIds','skills','otherCharacters']);
const shared=(s:GameState)=>Object.fromEntries(Object.entries(s).filter(([k])=>!LOCAL.has(k)));
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function ids(s:GameState){
 if(!s.character||!Array.isArray(s.otherCharacters??[])||(s.otherCharacters??[]).some(p=>!p?.character))return fail('roster_settlement_scope_unverified');
 const rows=[s.character.id,...(s.otherCharacters??[]).map(p=>p.character.id)];
 if(rows.length>3||rows.some(id=>!uuid.test(id))||new Set(rows).size!==rows.length)return fail('roster_settlement_scope_unverified');
 return rows;
}
export function rosterSettlementOrderV167(s:GameState,accountId:string){
 const roster=ids(s);
 if(s.account.longTermAccountScopeId!==accountId||!s.otherCharacters?.some(p=>p.activity!==null))return fail('roster_settlement_scope_unverified');
 return [...roster.slice(1),roster[0]];
}
function lane(s:GameState,id:string,now:number){
 // Canonical switching may perform passive recovery, but cannot claim the
 // selected activity. Normalize only that recovery to the common clock.
 return settleOutOfCombatRecovery(projectCharacter(s,id),now);
}
function local(s:GameState){
 return Object.fromEntries(Object.entries(s).filter(([k])=>LOCAL.has(k)&&k!=='otherCharacters'));
}
function rosterProgress(s:GameState){
 return [s.character!,...(s.otherCharacters??[]).map(p=>p.character)].map(c=>({
  id:c.id,level:c.level,xp:c.xp,skills:projectCharacter(s,c.id).skills,
 })).sort((a,b)=>a.id.localeCompare(b.id));
}
export function assertUnsettledLaneV167(original:GameState,current:GameState,id:string,now:number,proof?:RosterRewardProofV170){
 const a=lane(original,id,now),b=lane(current,id,now);
 // Projecting the same hero also canonicalizes the character-specific
 // seasonal compatibility fields in the account. Compare the full rest.
 if(!a.activity||digest(local(a))!==digest(local(b)))return fail('roster_settlement_shared_inputs_changed');
 if(proof){if('mode' in proof){if(proof.mode==='queue')assertQueueSharedInputsV170(proof,a,b);else assertNativeSharedInputsV169(proof,a,b);}else assertGatheringSharedInputsV168(proof,a,b);return;}
 if(digest(shared(a))!==digest(shared(b))||digest(rosterProgress(original))!==digest(rosterProgress(current)))return fail('roster_settlement_shared_inputs_changed');
}
export function assertOtherLanesPreservedV167(before:GameState,after:GameState,outgoingId:string,now:number){
 const old=ids(before),next=ids(after);
 if(digest([...old].sort())!==digest([...next].sort()))return fail('roster_settlement_roster_changed');
 for(const id of old){
  if(id===outgoingId)continue;
  const a=lane(before,id,now),b=lane(after,id,now);
  assertSwitchLanePreservedV164(a,b);
  if(digest(local(a))!==digest(local(b)))return fail('roster_settlement_other_lane_changed');
 }
}
export function assertRosterLaneAtBoundaryV167(s:GameState,now:number){
 if(!s.character||s.character.classTraining||s.activity&&s.activity.lastClaimAtMs!==now)return fail('roster_settlement_cursor_unverified');
}
