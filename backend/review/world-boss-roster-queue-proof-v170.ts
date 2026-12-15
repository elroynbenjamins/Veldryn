/** Unmounted mixed queue replay equivalence. Keep a full original projection
 * only in memory under the same account lock. Never persist a shadow claim. */
import type {GameState} from '../../apps/mobile/src/core/types';
import type {GameCommandResult} from '../../apps/mobile/src/core/game-commands';
import {offlineCapSeconds} from '../../apps/mobile/src/core/offline-cap';
import {characterPermanentMultipliers} from '../../apps/mobile/src/core/permanent-boosts';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {isMixedQueueEntryV163,isMixedQueueActivityV163} from './world-boss-mixed-queue-v163';
import {assertFaithCustodyV170} from './world-boss-faith-custody-v170';
import type {Snapshot} from './world-boss-gathering-settlement-v126';
import type {RosterRewardProofV169} from './world-boss-roster-native-proof-v169';
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const digest=(v:unknown)=>enemyV2SnapshotDigest(v??null);
const LOCAL=new Set(['character','inventory','overflow','activity','outOfCombatSinceMs','outOfCombatRegenRemainder','currentRegionId','quests','unlockedMonsterIds','exploredRouteIds','defeatedBossIds','skills','otherCharacters','account']);
const counters=['longTermMetrics','monsterMasteryPoints','familyMasteryPoints'] as const;
const safeAccount=(s:GameState)=>Object.fromEntries(Object.entries(s.account).filter(([k])=>k!=='professionMasteryByAction'&&!(counters as readonly string[]).includes(k)));
const shared=(s:GameState)=>Object.fromEntries(Object.entries(s).filter(([k])=>!LOCAL.has(k)));
function supported(s:GameState){
 const a=s.activity,c=s.character;
 if(!a||!c||!isMixedQueueActivityV163(a)||(!a.queueManaged&&!c.activityQueue?.length)||c.classTraining||c.activeMealBuff||s.account.equipmentCraftingQueue?.length||c.activityQueue?.some(e=>!isMixedQueueEntryV163(e)))return false;
 if(!s.account.faithProgress&&(a.kind==='faith'||c.activityQueue?.some(e=>e.kind==='faith')))return false;
 return true;
}
function monotonic(before:Record<string,number>|undefined,after:Record<string,number>|undefined){
 return Object.entries(before??{}).every(([k,n])=>Number.isSafeInteger(n)&&n>=0&&Number.isSafeInteger(after?.[k])&&after![k]>=n)&&Object.values(after??{}).every(n=>Number.isSafeInteger(n)&&n>=0);
}
function masteryMonotonic(a:GameState,b:GameState){
 const old=a.account.professionMasteryByAction??{},next=b.account.professionMasteryByAction??{};
 return Object.entries(next).every(([id,r])=>r.actionId===id&&Number.isSafeInteger(r.points)&&r.points>=0&&Number.isSafeInteger(r.updatedAtMs)&&r.updatedAtMs>=0)&&Object.entries(old).every(([id,r])=>!!next[id]&&next[id].points>=r.points&&next[id].updatedAtMs>=r.updatedAtMs);
}
export type QueueRewardProofV170=Readonly<{mode:'queue';accountId:string;characterId:string;now:number;activityDigest:string;snapshotDigest:string|null;baseline:GameState}>;
export type RosterRewardProofV170=RosterRewardProofV169|QueueRewardProofV170;
export function captureQueueRewardProofV170(s:GameState,snapshot:Snapshot|null,now:number):QueueRewardProofV170|undefined{
 if(!supported(s)||!s.character||!s.activity||!s.account.longTermAccountScopeId)return;
 assertFaithCustodyV170(s);
 if(!Number.isSafeInteger(now)||now<s.activity.lastClaimAtMs)return fail('roster_queue_proof_scope');
 return Object.freeze({mode:'queue',accountId:s.account.longTermAccountScopeId,characterId:s.character.id,now,activityDigest:digest(s.activity),snapshotDigest:snapshot?.digest??null,baseline:structuredClone(s)});
}
export function assertQueueSharedInputsV170(proof:QueueRewardProofV170,a:GameState,b:GameState){
 assertFaithCustodyV170(a);assertFaithCustodyV170(b);
 if(!supported(a)||!supported(b)||a.character?.id!==proof.characterId||b.character?.id!==proof.characterId||a.account.longTermAccountScopeId!==proof.accountId||b.account.longTermAccountScopeId!==proof.accountId||digest(a.activity)!==proof.activityDigest||digest(b.activity)!==proof.activityDigest||
 digest(a.character.activityQueue)!==digest(b.character.activityQueue)||digest(a.character.activityQueueCombatRecovery)!==digest(b.character.activityQueueCombatRecovery)||a.character.activityQueuePausedReason!==b.character.activityQueuePausedReason||
 digest(shared(a))!==digest(shared(b))||digest(safeAccount(a))!==digest(safeAccount(b))||!masteryMonotonic(a,b)||counters.some(k=>!monotonic(a.account[k],b.account[k]))||
 offlineCapSeconds(a)!==offlineCapSeconds(b)||digest(characterPermanentMultipliers(a))!==digest(characterPermanentMultipliers(b)))return fail('roster_queue_shared_inputs_changed');
}
function resultView(r:GameCommandResult){
 const s=r.state;
 return {reward:r.reward,contributions:r.contributions,character:s.character,activity:s.activity,inventory:s.inventory,bank:s.bank,overflow:s.overflow,skills:s.skills,quests:s.quests,currentRegionId:s.currentRegionId,unlockedMonsterIds:s.unlockedMonsterIds,exploredRouteIds:s.exploredRouteIds,defeatedBossIds:s.defeatedBossIds,outOfCombatSinceMs:s.outOfCombatSinceMs,outOfCombatRegenRemainder:s.outOfCombatRegenRemainder,rewardRemainders:s.rewardRemainders,faithProgress:s.account.faithProgress,masteryMaterialRemainders:s.account.masteryMaterialRemainders};
}
export function assertQueueClaimEquivalentV170(proof:QueueRewardProofV170,shadow:GameCommandResult,actual:GameCommandResult,shadowSnapshot:Snapshot|null,actualSnapshot:Snapshot|null,shadowLaunches:unknown,actualLaunches:unknown){
 assertFaithCustodyV170(shadow.state);assertFaithCustodyV170(actual.state);
 if(!shadow.reward||!actual.reward||shadow.state.character?.id!==proof.characterId||actual.state.character?.id!==proof.characterId||shadow.state.account.longTermAccountScopeId!==proof.accountId||actual.state.account.longTermAccountScopeId!==proof.accountId||digest(resultView(shadow))!==digest(resultView(actual))||(shadowSnapshot?.digest??null)!==(actualSnapshot?.digest??null)||digest(shadowLaunches)!==digest(actualLaunches))return fail('roster_queue_reward_changed');
}
