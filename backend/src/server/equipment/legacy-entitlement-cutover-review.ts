import {LEGACY_V33_REWARD_CUTOVER_AT_MS,legacyRewardDecision} from '../../../../apps/mobile/src/core/legacy-equipment-reward-boundary';
/** Unmounted classification only. No mint, claim, custody, refund, deletion or release authority.
 * The future repository must supply independently verified original earning time,
 * immutable receipt and authenticated recipient, under its own transaction lock.
 */
export type EntitlementSource='dungeon'|'world_boss'|'party_event';
export type EntitlementStage='new_selection'|'frozen_entitlement'|'committed_receipt';
export type EntitlementEvidence={source:EntitlementSource;stage:EntitlementStage;itemId:string;earnedAtMs?:number;verifiedFrozenRecord?:boolean};
export type EntitlementDisposition='unchanged'|'eligible_new_selection'|'retire_new_selection'|'preserve_existing_record'|'manual_reconciliation';
export function classifyLegacyEntitlementForReview(row:EntitlementEvidence,cutoverAtMs:number|null=LEGACY_V33_REWARD_CUTOVER_AT_MS):Readonly<{disposition:EntitlementDisposition;authorization:false}>{
 const result=(disposition:EntitlementDisposition)=>({disposition,authorization:false as const});
 if(!row||!['dungeon','world_boss','party_event'].includes(row.source)||!['new_selection','frozen_entitlement','committed_receipt'].includes(row.stage)||typeof row.itemId!=='string'||!row.itemId.trim())return result('manual_reconciliation');
 const decision=legacyRewardDecision(row.itemId,row.earnedAtMs,cutoverAtMs);
 if(row.stage!=='new_selection'){
  if(row.verifiedFrozenRecord!==true||decision==='unresolved_time'||decision==='retired_new_reward')return result('manual_reconciliation');
  return result('preserve_existing_record');
 }
 if(decision==='unresolved_time')return result('manual_reconciliation');
 if(decision==='retired_new_reward')return result('retire_new_selection');
 if(decision==='pre_cutover')return result('eligible_new_selection');
 return result('unchanged');
}
