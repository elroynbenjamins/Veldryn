/** Private commit-shape rehearsal, NOT a live settlement authority.
 * The journal comes from the authenticated disposable checkpoint ledger.
 * Do not send the result to the canonical gameplay RPC. A future live
 * engine must run inside the canonical command context with current
 * entitlements, wallet, grants and normal pre/post-command processing. */
import type {GameState,RewardBundle} from '../../apps/mobile/src/core/types';
import type {PartySettledActivitySegment23} from '../../apps/mobile/src/core/game';
import {combineActivityRewards} from '../../apps/mobile/src/core/activity-rewards';
import {GATHERING} from '../../apps/mobile/src/content/skills';
import {HERB_NODES} from '../../apps/mobile/src/content/herbalism';
import {MONSTERS} from '../../apps/mobile/src/content/monsters';
import {partyEventSaveDigest23 as digest} from './party-event-save-digest-23';
import {offlineCapSeconds} from '../../apps/mobile/src/core/offline-cap';
const gathering=new Set(['mining','woodcutting','fishing','herbalism']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const sha=/^[a-f0-9]{64}$/;
function fail(reason:string):never{throw Error('party_mixed_commit_plan_23_'+reason);}
const whole=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
type Contribution={kind:'combat'|'gathering';contentId:string;units:number;metric:string;skillId?:string;questUnits?:number;startedAtMs:number;settledAtMs:number;segmentIndex:number};
type ProjectEffort={kind:'combat'|'skilling'|'crafting';activity?:'gathering';startsAtMs:number;endsAtMs:number};
type CombatEffort={kind:'combat';combatEffort:{startsAtMs:number;endsAtMs:number}};
type SegmentEntry={sourceKey:string;segmentIndex:number;kind:string;targetId:string;startedAtMs:number;settledAtMs:number;
 rewardDigest:string;contributions:Contribution[];guildPveEffort:CombatEffort[];guildProjectEffort:ProjectEffort[];entryDigest:string};
export type PartyMixedCommitScope23={accountId:string;characterId:string;expectedRevision:number;sourceDigest:string;equipmentDigest:string;buildDigest:string;startedAtMs:number;endMs:number};
export function planPartyMixedCommitReview23(scope:PartyMixedCommitScope23,source:GameState,projected:GameState,journal:readonly PartySettledActivitySegment23[]){
 if(!uuid.test(scope.accountId)||!uuid.test(scope.characterId)||!whole(scope.expectedRevision)||scope.expectedRevision<1||scope.expectedRevision>=Number.MAX_SAFE_INTEGER||
  !sha.test(scope.sourceDigest)||!sha.test(scope.equipmentDigest)||!sha.test(scope.buildDigest)||
  !whole(scope.startedAtMs)||!whole(scope.endMs)||scope.endMs-scope.startedAtMs<1000||
  scope.endMs-scope.startedAtMs>offlineCapSeconds(source)*1000||source.activity?.lastClaimAtMs!==scope.startedAtMs||
  digest(source)!==scope.sourceDigest||source.character?.id!==scope.characterId||projected.character?.id!==scope.characterId||
  source.account.longTermAccountScopeId!==scope.accountId||projected.account.longTermAccountScopeId!==scope.accountId||
  source.character.classId!==projected.character.classId||!whole(source.character.gold)||!whole(projected.character.gold)||
  !whole(source.character.xp)||!whole(projected.character.xp)||projected.character.xp<source.character.xp||
  !journal.length||journal.length>96)fail('scope');
 const contributions:Contribution[]=[],guildPveEffort:CombatEffort[]=[],guildProjectEffort:ProjectEffort[]=[],segmentReceipts:SegmentEntry[]=[];
 const blockers=new Set<string>(['canonical_command_context_not_integrated']),keys=new Set<string>();
 let last=scope.startedAtMs,combatXp=0,combatGold=0,combatKills=0;
 for(const [segmentIndex,segment] of journal.entries()){
  const {activity:a,reward:r,settledAtMs:at}=segment,start=a.lastClaimAtMs;
  if(!whole(start)||start<last||!whole(at)||at<start||at>scope.endMs||
   !whole(r.kills)||!whole(r.xp)||!whole(r.gold)||!Number.isFinite(r.elapsedSeconds)||r.elapsedSeconds<0||
   r.elapsedSeconds>(at-start)/1000+1e-6||r.activityResults!==undefined||!Array.isArray(r.items)||
   r.items.some(row=>typeof row.itemId!=='string'||!row.itemId||!whole(row.quantity)||row.quantity<1))
   fail('segment');
  if(segmentIndex===0&&(a.kind!==source.activity!.kind||a.targetId!==source.activity!.targetId||start!==scope.startedAtMs))fail('first_segment');
  last=at;
  const contributionFrom=contributions.length,pveFrom=guildPveEffort.length,projectFrom=guildProjectEffort.length;
  if(a.kind==='combat'){
   if(!MONSTERS.some(row=>row.id===a.targetId&&!row.boss)||!r.combatEffort||
    r.combatEffort.startsAtMs!==start||!Number.isFinite(r.combatEffort.endsAtMs)||
    r.combatEffort.endsAtMs<start||r.combatEffort.endsAtMs>at+1e-6)fail('combat_effort');
   combatXp+=r.xp;combatGold+=r.gold;combatKills+=r.kills;
   guildPveEffort.push({kind:'combat',combatEffort:r.combatEffort});
   guildProjectEffort.push({kind:'combat',...r.combatEffort});
   if(r.kills>0)contributions.push({kind:'combat',contentId:a.targetId,units:r.kills,metric:'verified_standard_enemy_kills',startedAtMs:start,settledAtMs:at,segmentIndex});
  }else if(gathering.has(a.kind)){
   const node=[...GATHERING,...HERB_NODES].find(row=>row.id===a.targetId&&row.skillId===a.kind);
   if(!node)fail('gathering_content');
   if(r.kills>0)contributions.push({kind:'gathering',contentId:a.targetId,units:r.kills*node.seconds/22,metric:'verified_weighted_gather_actions',skillId:node.skillId,questUnits:r.kills,startedAtMs:start,settledAtMs:at,segmentIndex});
   if(r.elapsedSeconds>0)guildProjectEffort.push({kind:'skilling',activity:'gathering',startsAtMs:start,endsAtMs:start+r.elapsedSeconds*1000});
  }else if(a.kind==='alchemy'||a.kind==='processing'){
   // Match executeGameCommand's existing timed-claim contribution policy.
   // Crafting progression is already in the projected save; guild effort
   // uses the verified elapsed work rather than inventing a second credit.
   if(r.elapsedSeconds>0)guildProjectEffort.push({kind:'crafting',startsAtMs:start,endsAtMs:start+r.elapsedSeconds*1000});
  }else if(a.kind!=='faith'&&a.kind!=='exploration')fail('activity_kind');
  // Stable per source revision and ordinal, not per target or caller nonce.
  const entry={sourceKey:'party-mixed-23:'+scope.accountId+':'+scope.expectedRevision+':'+segmentIndex,
   segmentIndex,kind:a.kind,targetId:a.targetId,startedAtMs:start,settledAtMs:at,rewardDigest:digest(segment),
   contributions:contributions.slice(contributionFrom),guildPveEffort:guildPveEffort.slice(pveFrom),guildProjectEffort:guildProjectEffort.slice(projectFrom)};
  segmentReceipts.push({...entry,entryDigest:digest(entry)});
 }
 if(!whole(combatXp)||!whole(combatGold)||!whole(combatKills)||projected.character.xp-source.character.xp!==combatXp)fail('combat_xp_reconciliation');
 for(const c of contributions){
  if(!Number.isFinite(c.units)||c.units<=0)fail('contribution_units');
  const key=c.kind+':'+c.contentId;
  if(keys.has(key))blockers.add('repeated_target_legacy_contribution_identity');
  keys.add(key);
 }
 if(contributions.length>4)blockers.add('legacy_contribution_array_limit');
 // The legacy commit attributes a source interval through the commit time,
 // not its actual settled end. A multi-segment queue needs a new exact
 // interval identity, rather than flattening earlier legs into the last.
 if(contributions.some(c=>c.settledAtMs!==scope.endMs))blockers.add('legacy_contribution_end_clock');
 const lastCombat=[...journal].reverse().find(row=>row.activity.kind==='combat');
 if(lastCombat&&!lastCombat.goalReached&&!lastCombat.reward.stoppedReason)blockers.add('unfinished_signature_hunt_requires_live_continuation');
 if(projected.activity?.kind==='combat')blockers.add('new_signature_hunt_requires_live_continuation');
 if(projected.activity&&projected.activity.lastClaimAtMs!==scope.endMs)blockers.add('unconsumed_activity_clock');
 // The existing receipt-derived muster path reads one response activity
 // kind. Mixed claims need segment-aware attribution before activation.
 if(journal.some(row=>row.activity.kind==='combat')&&journal.some(row=>row.activity.kind!=='combat'))blockers.add('mixed_muster_receipt_attribution');
 const reward:RewardBundle=combineActivityRewards(journal.map(({activity,reward,goalReached})=>({activity,reward,goalReached})));
 // Presentation totals only. Never apply this aggregate on top of the
 // already settled projected save. Wallet may include queue reservations
 // and refunds, so the canonical next wallet is the exact save value.
 return {schema:'party-mixed-canonical-commit-plan-23-review' as const,scope,
  expectedWalletGold:source.character.gold,nextWalletGold:projected.character.gold,nextRevision:scope.expectedRevision+1,
  projectedSaveDigest:digest(projected),journalDigest:digest(journal),combatXp,combatGold,combatKills,
  reward,contributions,guildPveEffort,guildProjectEffort,segmentReceipts,segmentPacketDigest:digest(segmentReceipts),blockers:[...blockers].sort(),
  canonicalCommitAuthorized:false as const,reviewOnly:true as const};
}
