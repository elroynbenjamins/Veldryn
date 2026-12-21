import {reserveGuildWeeklyReviewV2,settleGuildWeeklyReviewV2,type GuildWeekReviewStateV2} from '../../combat/v2/guild-weekly-settlement-review';
import {readIssuedGuildReviewEvidenceV2} from '../../combat/v2/guild-owned-combat-review';
import {buildContractFocusCardV112,planContractFocusBallotV112,type ContractFocusOfferV112} from '../party-contract-focus-vote-review-v112';
import {permanentPartyRosterDigestV109,planPermanentPartyRosterWriteV109,type PartyStorageSnapshotV109} from '../permanent-party-roster-write-plan-v109';
import {planPartyRoleSwapResponseV107} from '../party-role-swap-transition-review-v107';
import {reviewPartyChatActionTransactionV106,type PartyChatStoreV106,type PartyChatTransactionV106,type PartyChatRequestV106,type PartyChatReceiptV106,type PartyChatEffectV106,type PartyChatWorkflowV106} from '../party-chat-action-transaction-review-v106';
import {projectPartyChatCardV105,type VoteCardV105,type ReadyCardV105,type RecruitmentCardV105,type AchievementCardV105} from '../party-chat-action-cards-review-v105';
import {projectPartySwapChatV104,type PartySwapChatProposalV104} from '../party-role-swap-chat-review-v104';
import {reviewPartyCharacterSwapV103,type PartyCharacterV103} from '../party-roster-character-swap-review-v103';
import {strict as assert} from 'node:assert';
import type {CombatantDefinition,CombatInput,CombatV2Resource} from '../../combat/types';
import {launchPlayer} from '../../combat/content/launch-combat';
import {
 EQUIPMENT_V2_TRAIT_ENGINE_POLICY,
 type VerifiedV2EquipmentEffectSource,
} from '../../combat/v2/equipment-trait-engine-authority';
import {enemyV2SnapshotDigest} from '../../combat/v2/enemy-engine-authority';
import {
 PARTY_EVENT_BOSS_TRAITS_V90_VERSION,
 preparePartyEventBossTraitKitV90,
} from '../weekly-party-boss-traits-v90';
import type {WeeklyPartyFamily,WeeklyPartyDifficulty} from '../weekly-party-events-v2';
import {partyEventTierBoss} from '../weekly-party-boss-v2';
import {captureVisualStateFrameV2,visualFrameDigestV2,type VisualStateFrameReviewV2} from '../../combat/v2/visual-state-frames-review';
import {reviewGuildOwnedCombatV2,type GuildOwnedRosterWitnessV2} from '../../combat/v2/guild-owned-combat-review';
import {reviewFrozenPartyEventReplayV96,reviewPartyEventVisualReplayV2} from '../weekly-party-event-replay-v96';
import {
 recordNonpayingPartyReviewV97,type NonpayingReviewReceiptV97,
 type ReviewLedgerStoreV97,type ReviewLedgerTransactionV97,
} from '../weekly-party-event-review-ledger-v97';
import {
 PARTY_EVENT_RESULT_AUDIT_V95_RELEASED,
 reviewPartyEventCombatResultV95,
} from '../weekly-party-event-result-audit-v95';
import {
 PARTY_EVENT_EQ2_TRAIT_V92_RELEASED,
 PARTY_EVENT_EQ2_TRAIT_V92_VERSION,
 PARTY_EVENT_EQ2_TRAIT_V92_MAX_MS,
 simulateFrozenPartyEventEquipmentV92,
 type FrozenPartyEventV92Witness,
 type VerifiedPartyEventV92Ports,
} from '../weekly-party-event-eq2-traits-v92';

const families:readonly WeeklyPartyFamily[]=[
 'broken_caravan','nightfall_hunt','broken_wards','lost_reliquary',
];
const names:Record<WeeklyPartyFamily,string>={
 broken_caravan:'Roadbreaker Captain',nightfall_hunt:'Nightfall Alpha',
 broken_wards:'The Unbound Guardian',lost_reliquary:'Reliquary Sentinel',
};
const difficulties:readonly WeeklyPartyDifficulty[]=['standard','veteran','heroic'];
const difficultyScales:Record<WeeklyPartyDifficulty,number>={
 standard:1,veteran:1.2,heroic:1.4,
};
const players:[string,CombatV2Resource][]=[
 ['Ironwarden','guard'],['Dawnkeeper','radiance'],
 ['Wayfinder','focus'],['Ravager','fury'],
];
const weekStartsAtMs=Date.UTC(2026,10,9,0,0,0);
const weekEndsAtMs=weekStartsAtMs+7*86400000;

function legacyBoss(family:WeeklyPartyFamily,difficulty:WeeklyPartyDifficulty,
 size:number,tier:number):CombatantDefinition{
 const scale=difficultyScales[difficulty];
 return {
  id:'PARTY_EVENT_BOSS',name:names[family],team:'enemies',role:'enemy',
  boss:true,level:25+2*(tier-1),
  stats:{
   maxHp:Math.round(size*5400*Math.pow(1.42,tier-1)*scale),
   attackPower:Math.round(355*Math.pow(1.20,tier-1)*scale),
   healingPower:0,
   defense:Math.round(520*Math.pow(1.16,tier-1)*scale),
   accuracy:750,evasion:110,critChance:.045,critMultiplier:1.4,haste:.03,
  },
  basicAttackMs:2700,basicAttackCoeff:.8,
  abilities:[
   {id:'PE_BOSS_SLAM',name:'Overwhelming Strike',cooldownMs:6900,
    castTimeMs:400,target:'current_target',priority:80,
    effects:[{kind:'damage',coeff:1.15}]},
   {id:'PE_BOSS_PULSE',name:'Rising Threat',cooldownMs:12000,
    castTimeMs:900,target:'all_enemies',priority:85,interruptible:true,
    effects:[{kind:'damage',coeff:.38+Math.min(.3,.03*tier)}]},
  ],
  phases:[{id:'ENRAGE',hpPct:.35,target:'self',
   effects:[{kind:'buff',tag:'damage_done',
    value:Math.min(.35,.07+.015*tier),durationMs:90_000}]}],
 };
}
function fixture(
 family:WeeklyPartyFamily,difficulty:WeeklyPartyDifficulty,
 partySize:number,tier:number,traits=true,
){
 const heroes=players.slice(0,partySize).map(([classId,resource],i)=>{
  const actor=launchPlayer(classId,25);
  return {...actor,id:'QA_V92_ACTOR_'+i,
   combatV2:{version:2 as const,resource,specializationId:'QA_V92_SPEC_'+classId}};
 });
 const sources:VerifiedV2EquipmentEffectSource[]=heroes.map(
  (actor,i):VerifiedV2EquipmentEffectSource=>({
  source:'server-persisted-equipment-v2',policy:EQUIPMENT_V2_TRAIT_ENGINE_POLICY,
  revision:3,accountId:'QA_ACCOUNT_'+i,characterId:'QA_CHAR_'+i,
  actorId:actor.id,ownedEquippedInstanceIds:['QA_COPY_'+i],
  equipmentReceiptDigest:(i+1).toString(16).repeat(64),
  basicAttackDamagePct:traits?2.5:0,
  abilityDamagePct:traits?3.5:0,
  reflectDamagePct:traits&&i===0?1.2:0,
  traits:traits?[{instanceId:'QA_COPY_'+i,traitId:
   i===0?'thornbound_riposte':i===1?'mending_echo':'sword_dance'}]:[],
 }));
 const boss=partyEventTierBoss(family,partySize,25,tier,difficulty);
 const eventId='QA_EVENT_'+family;
 const seed=['QA_V92',family,difficulty,partySize,tier,traits?'trait':'plain'].join('_');
 const combat:CombatInput={
  seed,players:heroes,enemies:[boss],maxDurationMs:PARTY_EVENT_EQ2_TRAIT_V92_MAX_MS,
 };
 const witness:FrozenPartyEventV92Witness={
  source:'server-persisted-party-boss-v92',
  ruleset:PARTY_EVENT_EQ2_TRAIT_V92_VERSION,
  phaseKitVersion:PARTY_EVENT_BOSS_TRAITS_V90_VERSION,
  mode:'new-run-only',encounterId:seed,
  eventId,partyId:'QA_PARTY_1',family,difficulty,tier,
  revision:2,seed,weekStartsAtMs,weekEndsAtMs,
  frozenAtMs:weekEndsAtMs-3600000,
  settlementAtMs:weekEndsAtMs+3600000,
  roster:sources.map(source=>({
   accountId:source.accountId,characterId:source.characterId,
   actorId:source.actorId,receiptRevision:source.revision,
   equipmentReceiptDigest:source.equipmentReceiptDigest,
  })),
 };
 // QA fixture only! Real deployment MUST independently load and lock these
 // records from V11/V18/V23/V87 and equipped-item storage. This fake callback
 // is *never* an approved persistence or victory source.
 const ports:VerifiedPartyEventV92Ports={verifyPersisted:(w,s,d)=>
  d===enemyV2SnapshotDigest({
   witness:w,combatDigest:enemyV2SnapshotDigest(combat),sources:s,
  })};
 return {witness,combat,sources,ports};
}
function denied(fn:()=>unknown,needle:string){
 let error:unknown;
 try{fn();}catch(caught:unknown){error=caught;}
 assert.ok(error!==undefined&&String(error).includes(needle),
  'expected '+needle+', got '+String(error));
}
const currentRoster:PartyCharacterV103[]=[
 {accountId:'A',characterId:'A_tank',classId:'IRONWARDEN'},
 {accountId:'B',characterId:'B_damage',classId:'RAVAGER'},
 {accountId:'C',characterId:'C_damage',classId:'HEXWEAVER'},
 {accountId:'D',characterId:'D_support',classId:'DAWNKEEPER'},
];
const alternateA:PartyCharacterV103={accountId:'A',characterId:'A_damage',classId:'WAYFINDER'};
const alternateB:PartyCharacterV103={accountId:'B',characterId:'B_tank',classId:'BASTION'};
const swapInput={
 partyId:'QA_PARTY_SWAP',mode:'dungeon' as const,phase:'lobby' as const,
 rosterRevision:7,expectedRevision:7,current:currentRoster,
 proposed:[alternateB,alternateA,...currentRoster.slice(2)],
 ownedCharacters:[...currentRoster,alternateA,alternateB],
 consents:[{accountId:'A',characterId:'A_damage',rosterRevision:7},
  {accountId:'B',characterId:'B_tank',rosterRevision:7}],
};
const swapped=reviewPartyCharacterSwapV103(swapInput,true);
assert.deepEqual(swapped.roster.map(r=>r.accountId),['A','B','C','D']);
assert.deepEqual(swapped.roster.map(r=>r.characterId),['A_damage','B_tank','C_damage','D_support']);
assert.equal(swapped.proposedRevision,8);
assert.equal(swapped.requiresFreshReadyCheck,true);
assert.equal(swapped.canPersist,false);
assert.equal(currentRoster[0]!.characterId,'A_tank');
denied(()=>reviewPartyCharacterSwapV103({...swapInput,expectedRevision:6},true),'stale_or_invalid_revision');
denied(()=>reviewPartyCharacterSwapV103({...swapInput,consents:swapInput.consents.slice(0,1)},true),'consent_missing_or_mismatched');
for(const phase of ['ready_check','committed_run','event_frozen'] as const)
 denied(()=>reviewPartyCharacterSwapV103({...swapInput,phase},true),'roster_locked');
denied(()=>reviewPartyCharacterSwapV103({...swapInput,proposed:[alternateA,...currentRoster.slice(1)],
 consents:swapInput.consents.slice(0,1)},true),'invalid_dungeon_roles');
denied(()=>reviewPartyCharacterSwapV103({...swapInput,ownedCharacters:currentRoster},true),'character_not_owned');
const flexible=reviewPartyCharacterSwapV103({...swapInput,mode:'party_event',current:currentRoster.slice(0,2),
 proposed:[alternateA,currentRoster[1]!],consents:swapInput.consents.slice(0,1)},true);
assert.equal(flexible.roster.length,2,'event lobby permits two damage characters');
denied(()=>reviewPartyCharacterSwapV103(swapInput),'unreleased');
const permanent={
 ...swapInput,mode:'persistent_party' as const,proposalId:'QA_SWAP_1',minimumLevel:10,
 ownedCharacters:swapInput.ownedCharacters.map(row=>({...row,combatLevel:25})),
 consents:swapInput.consents.map(row=>({...row,partyId:swapInput.partyId,proposalId:'QA_SWAP_1'})),
};
const permanentResult=reviewPartyCharacterSwapV103(permanent,true);
assert.equal(permanentResult.partyId,permanent.partyId);
assert.deepEqual(permanentResult.roster.map(row=>row.characterId),['A_damage','B_tank','C_damage','D_support']);
assert.ok(permanentResult.roster.every(row=>row.combatLevel===25));
assert.equal(permanentResult.canPersist,false);
denied(()=>reviewPartyCharacterSwapV103({...permanent,proposed:[alternateA,...currentRoster.slice(1)],
 consents:permanent.consents.slice(0,1)},true),'coordinated_swap_required');
denied(()=>reviewPartyCharacterSwapV103({...permanent,consents:permanent.consents.map(row=>({...row,proposalId:'OTHER'}))},true),'invalid_consent');
denied(()=>reviewPartyCharacterSwapV103({...permanent,ownedCharacters:permanent.ownedCharacters.map(row=>
 row.characterId==='A_damage'?{...row,combatLevel:9}:row)},true),'character_minimum_level_not_met');
denied(()=>reviewPartyCharacterSwapV103({...permanent,ownedCharacters:[...permanent.ownedCharacters,
 {accountId:'A',characterId:'A_second_tank',classId:'BASTION',combatLevel:25}]},true),'multiple_characters_same_role');
const partialPermanent=reviewPartyCharacterSwapV103({...permanent,current:currentRoster.slice(0,2),
 proposed:[alternateB,alternateA]},true);
assert.equal(partialPermanent.roster.length,2,'permanent partial party retains existing role slots');
const third:{accountId:string;characterId:string;classId:'STONECALLER';combatLevel:number}={
 accountId:'B',characterId:'B_support',classId:'STONECALLER',combatLevel:25};
const fourth:{accountId:string;characterId:string;classId:'DREADGUARD';combatLevel:number}={
 accountId:'D',characterId:'D_tank',classId:'DREADGUARD',combatLevel:25};
const rotation=reviewPartyCharacterSwapV103({...permanent,proposed:[alternateA,third,currentRoster[2]!,fourth],
 ownedCharacters:[...permanent.ownedCharacters,third,fourth],
 consents:[{accountId:'A',characterId:'A_damage',rosterRevision:7},
 {accountId:'B',characterId:'B_support',rosterRevision:7},
 {accountId:'D',characterId:'D_tank',rosterRevision:7}].map(row=>({...row,partyId:permanent.partyId,proposalId:permanent.proposalId}))},true);
assert.equal(rotation.changedAccounts.length,3,'consented three-way rotation');
denied(()=>reviewPartyCharacterSwapV103({...permanent,proposed:[alternateA,third,...currentRoster.slice(2)],
 ownedCharacters:[...permanent.ownedCharacters,third],
 consents:permanent.consents.map(row=>row.accountId==='B'?{...row,characterId:third.characterId}:row)},true),'party_role_distribution_changed');
console.log('PARTY_PERMANENT_ROLE_SWAP_REVIEW_OK: paired/three-way consent, stable role counts, owned hero and minimum level');
const chatProposal:PartySwapChatProposalV104={
 proposalId:'QA_SWAP_1',partyId:'QA_PARTY_SWAP',messageId:'QA_SYSTEM_MSG',
 rosterRevision:7,createdAtMs:1000,state:'pending',
 members:[
  {accountId:'A',fromRole:'tank',toRole:'damage',fromCharacterId:'A_tank',toCharacterId:'A_damage',accepted:true},
  {accountId:'B',fromRole:'damage',toRole:'tank',fromCharacterId:'B_damage',toCharacterId:'B_tank',accepted:false},
 ],
};
const chatInput={
 proposal:chatProposal,message:{id:'QA_SYSTEM_MSG',partyId:'QA_PARTY_SWAP',accountId:null,isSystem:true},
 viewerAccountId:'B',activePartyId:'QA_PARTY_SWAP',activeAccountIds:['A','B','C','D'],
 rosterRevision:7,serverNowMs:300999,
};
const chatCard=projectPartySwapChatV104(chatInput,true);
assert.equal(chatCard.status,'pending');
assert.equal(chatCard.showAccept,true);
assert.equal(chatCard.showDecline,true);
assert.equal(chatCard.acceptedCount,1);
assert.equal(chatCard.canExecute,false);
for(const viewerAccountId of ['A','C','D'])
 assert.equal(projectPartySwapChatV104({...chatInput,viewerAccountId},true).showAccept,false);
const expiredChat=projectPartySwapChatV104({...chatInput,serverNowMs:301000},true);
assert.equal(expiredChat.status,'expired');
assert.equal(expiredChat.showAccept,false);
assert.equal(projectPartySwapChatV104({...chatInput,rosterRevision:8},true).status,'stale');
assert.equal(projectPartySwapChatV104({...chatInput,viewerAccountId:'A',activeAccountIds:['A','C','D']},true).status,'stale');
for(const state of ['declined','cancelled','expired'] as const)
 assert.equal(projectPartySwapChatV104({...chatInput,proposal:{...chatProposal,state}},true).showAccept,false);
const completedChat=projectPartySwapChatV104({...chatInput,rosterRevision:9,serverNowMs:400000,
 proposal:{...chatProposal,state:'completed',committedRevision:8,members:chatProposal.members.map(m=>({...m,accepted:true}))}},true);
assert.equal(completedChat.status,'completed');
assert.equal(completedChat.showAccept,false);
denied(()=>projectPartySwapChatV104({...chatInput,proposal:{...chatProposal,state:'completed',committedRevision:8}},true),'missing_completion_evidence');
denied(()=>projectPartySwapChatV104({...chatInput,message:{...chatInput.message,accountId:'B',isSystem:false}},true),'chat_scope_mismatch');
denied(()=>projectPartySwapChatV104({...chatInput,message:{...chatInput.message,id:'FORGED'}},true),'chat_scope_mismatch');
denied(()=>projectPartySwapChatV104({...chatInput,viewerAccountId:'OUTSIDER'},true),'chat_scope_mismatch');
denied(()=>projectPartySwapChatV104({...chatInput,activePartyId:'OTHER_PARTY'},true),'chat_scope_mismatch');
denied(()=>projectPartySwapChatV104(chatInput),'unreleased');
console.log('PARTY_ROLE_SWAP_CHAT_V104_REVIEW_OK');
const swapTransition={scope:chatInput,response:'accept' as const,current:currentRoster,
 ownedCharacters:permanent.ownedCharacters,minimumLevel:10,phase:'lobby' as const};
const finalSwap=planPartyRoleSwapResponseV107(swapTransition,true);
assert.equal(finalSwap.proposal.state,'completed');
assert.equal(finalSwap.proposedRevision,8);
assert.equal(finalSwap.refreshRoster,true);
assert.equal(finalSwap.canPersist,false);
assert.deepEqual(finalSwap.roster?.map(x=>x.characterId),['A_damage','B_tank','C_damage','D_support']);
assert.equal(currentRoster[0]!.characterId,'A_tank');
const initiallyUnaccepted={...chatProposal,members:chatProposal.members.map(m=>({...m,accepted:false}))};
const firstConsent=planPartyRoleSwapResponseV107({...swapTransition,scope:{...chatInput,proposal:initiallyUnaccepted,viewerAccountId:'A'}},true);
assert.equal(firstConsent.proposal.state,'pending');
assert.equal(firstConsent.roster,null);
assert.equal(firstConsent.proposedRevision,7);
assert.equal(firstConsent.refreshRoster,false);
const afterBoth=planPartyRoleSwapResponseV107({...swapTransition,scope:{...chatInput,proposal:firstConsent.proposal}},true);
assert.deepEqual(afterBoth.roster,finalSwap.roster);
const declined=planPartyRoleSwapResponseV107({...swapTransition,response:'decline'},true);
assert.equal(declined.proposal.state,'declined');
assert.equal(declined.roster,null);
denied(()=>planPartyRoleSwapResponseV107({...swapTransition,scope:{...chatInput,serverNowMs:301000}},true),'response_not_allowed');
denied(()=>planPartyRoleSwapResponseV107({...swapTransition,scope:{...chatInput,viewerAccountId:'C'}},true),'response_not_allowed');
denied(()=>planPartyRoleSwapResponseV107({...swapTransition,phase:'committed_run'},true),'roster_locked');
denied(()=>planPartyRoleSwapResponseV107({...swapTransition,ownedCharacters:permanent.ownedCharacters.filter(x=>x.characterId!=='B_tank')},true),'character_mismatch');
denied(()=>planPartyRoleSwapResponseV107({...swapTransition,minimumLevel:26},true),'character_minimum_level_not_met');
denied(()=>planPartyRoleSwapResponseV107(swapTransition),'unreleased');
console.log('PARTY_ROLE_SWAP_TRANSITION_V107_REVIEW_OK');
const storageSnapshot:PartyStorageSnapshotV109={
 partyId:chatInput.activePartyId,status:'active',leaderAccountId:'A',leaderCharacterId:'A_tank',
 minimumLevel:10,updatedAt:'2026-11-27T12:00:00Z',
 rows:currentRoster.map((member,index)=>({partyId:chatInput.activePartyId,
 accountId:member.accountId,characterId:member.characterId,
 role:(['tank','damage','damage','support'] as const)[index]!,
 joinedAt:'2026-11-01T12:00:00Z',leftAt:null})),
};
const rosterDigest=permanentPartyRosterDigestV109(storageSnapshot);
const storageInput={snapshot:storageSnapshot,originalRosterDigest:rosterDigest,transition:swapTransition};
const writePlan=planPermanentPartyRosterWriteV109(storageInput,true);
assert.equal(writePlan.updates.length,2);
assert.equal(writePlan.nextLeaderCharacterId,'A_damage');
assert.equal(writePlan.leaderAccountId,'A');
assert.equal(writePlan.requiresAtomicReadback,true);
assert.equal(writePlan.canPersist,false);
assert.ok(writePlan.updates.every(row=>row.expectedJoinedAt==='2026-11-01T12:00:00Z'));
assert.equal(storageSnapshot.rows[0]!.characterId,'A_tank');
assert.equal(permanentPartyRosterDigestV109({...storageSnapshot,rows:[...storageSnapshot.rows].reverse()}),rosterDigest);
const historicalCollision:PartyStorageSnapshotV109={...storageSnapshot,rows:[...storageSnapshot.rows,
 {partyId:storageSnapshot.partyId,accountId:'A',characterId:'A_damage',role:'damage',
 joinedAt:'2026-10-01T12:00:00Z',leftAt:'2026-10-02T12:00:00Z'}]};
denied(()=>planPermanentPartyRosterWriteV109({...storageInput,snapshot:historicalCollision},true),'historical_character_key_collision');
denied(()=>planPermanentPartyRosterWriteV109({...storageInput,snapshot:{...storageSnapshot,updatedAt:'2026-11-27T12:01:00Z'}},true),'stale_roster');
const declinedWrite=planPermanentPartyRosterWriteV109({...storageInput,transition:{...swapTransition,response:'decline'}},true);
assert.equal(declinedWrite.updates.length,0);
assert.equal(declinedWrite.nextLeaderCharacterId,'A_tank');
const pendingWrite=planPermanentPartyRosterWriteV109({...storageInput,transition:{...swapTransition,scope:{...chatInput,proposal:initiallyUnaccepted,viewerAccountId:'A'}}},true);
assert.equal(pendingWrite.updates.length,0);
denied(()=>planPermanentPartyRosterWriteV109(storageInput),'unreleased');
console.log('PERMANENT_PARTY_ROSTER_WRITE_PLAN_V109_REVIEW_OK');


const workflowBase={partyId:'QA_PARTY_SWAP',messageId:'QA_SYSTEM_MSG',sourceId:'QA_SOURCE',
 createdAtMs:1000,expiresAtMs:301000,rosterRevision:7,sourceRevision:2,state:'pending' as const,
 eligibleAccountIds:['A','B','C','D']};
const cardScope={...chatInput,leaderAccountId:'A',currentSourceRevision:2};
const options=[{id:'hunt',labelKey:'contract_hunt'},{id:'gather',labelKey:'contract_gather'}];
for(const kind of ['contract_vote','event_vote'] as const){
 const vote:VoteCardV105={...workflowBase,kind,options,ballots:[{accountId:'A',optionId:'hunt'}]};
 const open=projectPartyChatCardV105({...cardScope,card:vote},true);
 assert.equal(open.kind,kind);
 assert.deepEqual(open.actions,['vote']);
 assert.equal(open.canExecute,false);
 assert.equal(open.canGrantRewards,false);
 if(open.kind!=='contract_vote'&&open.kind!=='event_vote')throw Error('wrong vote card');
 assert.equal(open.options[0]!.votes,1);
 assert.equal(open.respondedCount,1);
 assert.deepEqual(projectPartyChatCardV105({...cardScope,card:vote,viewerAccountId:'A'},true).actions,[]);
 assert.deepEqual(projectPartyChatCardV105({...cardScope,card:vote,serverNowMs:301000},true).actions,[]);
 assert.deepEqual(projectPartyChatCardV105({...cardScope,card:vote,currentSourceRevision:3},true).actions,[]);
 assert.deepEqual(projectPartyChatCardV105({...cardScope,card:vote,rosterRevision:8},true).actions,[]);
 assert.deepEqual(projectPartyChatCardV105({...cardScope,card:{...vote,state:'completed',selectedOptionId:'hunt'}},true).actions,[]);
 denied(()=>projectPartyChatCardV105({...cardScope,card:{...vote,ballots:[...vote.ballots,...vote.ballots]}},true),'invalid_ballot');
 denied(()=>projectPartyChatCardV105({...cardScope,card:{...vote,ballots:[{accountId:'OUTSIDER',optionId:'hunt'}]}},true),'invalid_ballot');
 denied(()=>projectPartyChatCardV105({...cardScope,card:{...vote,ballots:[{accountId:'A',optionId:'FORGED'}]}},true),'invalid_ballot');
 denied(()=>projectPartyChatCardV105({...cardScope,card:{...vote,state:'completed',selectedOptionId:'FORGED'}},true),'invalid_vote_result');
}
const groupReady:ReadyCardV105={...workflowBase,kind:'group_readiness',responses:[
 {accountId:'A',ready:true},{accountId:'C',ready:false}]};
const readyCard=projectPartyChatCardV105({...cardScope,card:groupReady},true);
assert.equal(readyCard.kind,'group_readiness');
if(readyCard.kind!=='group_readiness')throw Error('wrong readiness card');
assert.deepEqual(readyCard.actions,['ready','not_ready']);
assert.equal(readyCard.readyCount,1);
assert.equal(readyCard.members.find(m=>m.accountId==='C')?.ready,false);
assert.equal(readyCard.canLaunchCombat,false);
assert.deepEqual(projectPartyChatCardV105({...cardScope,card:groupReady,viewerAccountId:'C'},true).actions,[]);
denied(()=>projectPartyChatCardV105({...cardScope,card:{...groupReady,responses:[...groupReady.responses,...groupReady.responses]}},true),'invalid_readiness');
const recruit:RecruitmentCardV105={...workflowBase,kind:'recruitment_request',eligibleAccountIds:['A'],applicantAccountId:'APPLICANT'};
const leaderCard=projectPartyChatCardV105({...cardScope,viewerAccountId:'A',card:recruit},true);
assert.deepEqual(leaderCard.actions,['accept','decline']);
const memberCard=projectPartyChatCardV105({...cardScope,card:recruit},true);
if(memberCard.kind!=='recruitment_request')throw Error('wrong recruitment card');
assert.equal(memberCard.applicantAccountId,null);
assert.deepEqual(memberCard.actions,[]);
assert.deepEqual(projectPartyChatCardV105({...cardScope,card:recruit,viewerAccountId:'A',rosterRevision:8},true).actions,[]);
denied(()=>projectPartyChatCardV105({...cardScope,card:recruit,leaderAccountId:'B'},true),'invalid_recruitment');
const achievement:AchievementCardV105={partyId:workflowBase.partyId,messageId:workflowBase.messageId,
 sourceId:'QA_CONTRACT',createdAtMs:1000,kind:'shared_achievement',achievementKind:'contract_completed',
 milestoneId:'tier_1',verifiedReceiptId:'QA_RECEIPT'};
const announcement=projectPartyChatCardV105({...cardScope,card:achievement},true);
if(announcement.kind!=='shared_achievement')throw Error('wrong achievement card');
assert.deepEqual(announcement.actions,[]);
assert.equal(announcement.canGrantRewards,false);
const duplicate=projectPartyChatCardV105({...cardScope,card:{...achievement,verifiedReceiptId:'RETRY_RECEIPT'}},true);
if(duplicate.kind!=='shared_achievement')throw Error('wrong achievement retry card');
assert.equal(duplicate.deduplicationKey,announcement.deduplicationKey);
denied(()=>projectPartyChatCardV105({...cardScope,card:achievement,message:{...cardScope.message,isSystem:false,accountId:'A'}},true),'chat_scope_mismatch');
denied(()=>projectPartyChatCardV105({...cardScope,card:achievement,viewerAccountId:'OUTSIDER'},true),'chat_scope_mismatch');
denied(()=>projectPartyChatCardV105({...cardScope,card:achievement}), 'unreleased');
console.log('PARTY_CHAT_ACTION_CARDS_V105_REVIEW_OK');
const contractWeek=Date.UTC(2026,10,23);
const contractFocusOffer:ContractFocusOfferV112={
 partyId:workflowBase.partyId,sourceId:workflowBase.sourceId,messageId:workflowBase.messageId,
 rosterRevision:7,sourceRevision:2,createdAtMs:contractWeek+1000,expiresAtMs:contractWeek+301000,
 weekStartsAtMs:contractWeek,weekEndsAtMs:contractWeek+604800000,
 eligibleAccountIds:['A','B','C','D'],instanceIds:['HUNT_INSTANCE','GATHER_INSTANCE'],ballots:[],
};
const contractInstances=[
 {id:'HUNT_INSTANCE',partyId:contractFocusOffer.partyId,definitionId:'HUNT',definitionVersion:1,
  cadence:'weekly' as const,seasonKey:'2026-11-23',startsAtMs:contractWeek,endsAtMs:contractWeek+604800000,
  status:'active' as const,labelKey:'contract_hunt',totalTargetPoints:100},
 {id:'GATHER_INSTANCE',partyId:contractFocusOffer.partyId,definitionId:'GATHER',definitionVersion:2,
  cadence:'weekly' as const,seasonKey:'2026-11-23',startsAtMs:contractWeek,endsAtMs:contractWeek+604800000,
  status:'active' as const,labelKey:'contract_gather',totalTargetPoints:100},
];
const focusInput={offer:contractFocusOffer,instances:contractInstances,
 scope:{...cardScope,serverNowMs:contractWeek+2000},optionId:'HUNT_INSTANCE'};
const focusCard=buildContractFocusCardV112(focusInput,true);
assert.deepEqual(focusCard.options.map(x=>x.id),contractFocusOffer.instanceIds);
const focusBallot=planContractFocusBallotV112(focusInput,true);
assert.deepEqual(focusBallot.ballot,{accountId:'B',optionId:'HUNT_INSTANCE'});
assert.equal(focusBallot.canAssignContract,false);
assert.equal(focusBallot.canChangeRewards,false);
assert.equal(focusBallot.canResolveVote,false);
assert.equal(contractFocusOffer.ballots.length,0);
denied(()=>planContractFocusBallotV112({...focusInput,optionId:'FORGED'},true),'invalid_option');
denied(()=>planContractFocusBallotV112({...focusInput,offer:{...contractFocusOffer,ballots:focusBallot.proposedBallots}},true),'vote_not_allowed');
denied(()=>planContractFocusBallotV112({...focusInput,scope:{...focusInput.scope,serverNowMs:contractFocusOffer.expiresAtMs}},true),'vote_not_allowed');
denied(()=>planContractFocusBallotV112({...focusInput,instances:contractInstances.map(x=>({...x,cadence:'mini_event' as const}))},true),'instance_not_eligible');
denied(()=>planContractFocusBallotV112({...focusInput,instances:contractInstances.map(x=>({...x,partyId:'OTHER_PARTY'}))},true),'instance_not_eligible');
denied(()=>planContractFocusBallotV112({...focusInput,instances:contractInstances.map(x=>({...x,status:'completed' as const}))},true),'instance_not_eligible');
denied(()=>planContractFocusBallotV112({...focusInput,instances:contractInstances.map(x=>({...x,seasonKey:'2026-11-16'}))},true),'instance_not_eligible');
denied(()=>planContractFocusBallotV112({...focusInput,instances:contractInstances.map(x=>({...x,definitionId:'HUNT'}))},true),'duplicate_definition');
denied(()=>planContractFocusBallotV112(focusInput),'unreleased');
console.log('PARTY_CONTRACT_FOCUS_V112_REVIEW_OK');

async function testPartyChatTransactionsV106(){
 const vote:VoteCardV105={...workflowBase,kind:'contract_vote',options,ballots:[]};
 const scope:PartyChatWorkflowV106={...cardScope,kind:'contract_vote',card:vote};
 let workflow=structuredClone(scope) as PartyChatWorkflowV106;
 let receipts=new Map<string,PartyChatReceiptV106>(),effects=new Map<string,PartyChatEffectV106>();
 let dispatches=0,tail:Promise<unknown>=Promise.resolve(),fault:'none'|'effect'|'receipt'='none';
 const store:PartyChatStoreV106={
  transact:<T>(_scope:{partyId:string;requestKey:string},fn:(tx:PartyChatTransactionV106)=>Promise<T>)=>{
   const run=tail.then(async()=>{
    const savedReceipts=structuredClone(receipts),savedEffects=structuredClone(effects),savedWorkflow=structuredClone(workflow);
    const tx:PartyChatTransactionV106={
     readReceipt:async key=>fault==='receipt'?null:receipts.get(key)??null,
     loadWorkflow:async()=>structuredClone(workflow),
     dispatch:async input=>{
      dispatches++;
      const effect:PartyChatEffectV106={sourceId:input.request.sourceId,actorAccountId:input.actorAccountId,
       requestDigest:enemyV2SnapshotDigest({actor:input.actorAccountId,request:input.request}),
       status:'response_recorded',effectId:'QA_EFFECT_'+dispatches};
      if(workflow.kind!=='contract_vote'||workflow.card.kind!=='contract_vote')throw Error('wrong fixture workflow');
      workflow={...workflow,card:{...workflow.card,ballots:[...workflow.card.ballots,
       {accountId:input.actorAccountId,optionId:input.request.optionId!}]}};
      effects.set(effect.effectId,effect);
      return effect;
     },
     readEffect:async key=>fault==='effect'?null:effects.get(key)??null,
     insertReceipt:async receipt=>{receipts.set(receipt.key,structuredClone(receipt));},
    };
    try{return await fn(tx);}catch(e){receipts=savedReceipts;effects=savedEffects;workflow=savedWorkflow;throw e;}
   });
   tail=run.catch(()=>undefined);return run;
  },
 };
 const request:PartyChatRequestV106={requestId:'QA_REQUEST',partyId:workflowBase.partyId,
  sourceId:workflowBase.sourceId,messageId:workflowBase.messageId,
  rosterRevision:7,sourceRevision:2,kind:'contract_vote',action:'vote',optionId:'hunt'};
 const execute=(req:PartyChatRequestV106=request,actorAccountId='B')=>
  reviewPartyChatActionTransactionV106({actorAccountId,request:req,store},true);
 for(const mode of ['effect','receipt'] as const){
  fault=mode;
  await assert.rejects(execute(),mode==='effect'?/missing_effect_readback/:/missing_receipt_readback/);
  assert.equal(receipts.size,0);assert.equal(effects.size,0);
  assert.deepEqual(workflow,scope,'both owner action and receipt roll back');
 }
 fault='none';
 await assert.rejects(execute({...request,optionId:'FORGED'}),/invalid_option/);
 await assert.rejects(execute({...request,rosterRevision:6}),/stale_scope/);
 await assert.rejects(execute(request,'OUTSIDER'),/chat_scope_mismatch/);
 const callsBefore=dispatches;
 const results=await Promise.all([execute(),execute()]);
 assert.equal(results.filter(x=>x.newlyRecorded).length,1);
 assert.deepEqual(results[0]!.receipt,results[1]!.receipt);
 assert.equal(dispatches,callsBefore+1);
 assert.equal(receipts.size,1);assert.equal(effects.size,1);
 await assert.rejects(execute({...request,optionId:'gather'}),/conflicting_replay/);
 await assert.rejects(execute({...request,requestId:'ANOTHER_REQUEST'}),/action_not_allowed/);
 workflow={...workflow,serverNowMs:301000,rosterRevision:8};
 const recovered=await execute();
 assert.equal(recovered.newlyRecorded,false,'lost acknowledgement replays after deadline/revision');
 assert.equal(dispatches,callsBefore+1);
 effects.clear();
 await assert.rejects(execute(),/missing_replay_evidence/);
 await assert.rejects(reviewPartyChatActionTransactionV106({actorAccountId:'B',request,store}),/unreleased/);
 console.log('PARTY_CHAT_ACTION_TRANSACTION_V106_REVIEW_OK');
}
void testPartyChatTransactionsV106().catch(error=>{console.error(error);process.exitCode=1;});



console.log('PARTY_ROSTER_SWAP_V103_REVIEW_OK: account-stable role exchange and frozen encounter isolation');
assert.equal(PARTY_EVENT_EQ2_TRAIT_V92_RELEASED,false);
let scenarios=0,traitEvents=0,baselineEvents=0;
let totalReflect=0,phases70=0,phases35=0,losses=0,timeouts=0;
const rows:Record<string,{
 scenarios:number;victories:number;wipes:number;timeouts:number;
 durationMs:number;damageTaken:number;traitEvents:number;
}>={};
for(const family of families)for(const difficulty of difficulties)
 for(const partySize of [2,3,4])for(const tier of [1,4,8,12]){
  const pair=fixture(family,difficulty,partySize,tier);
  const before=enemyV2SnapshotDigest({witness:pair.witness,
   combat:pair.combat,sources:pair.sources});
  const result=simulateFrozenPartyEventEquipmentV92(pair,true);
  const replay=simulateFrozenPartyEventEquipmentV92(pair,true);
  assert.deepEqual(result,replay,'full V2 equipment trait replay: '+pair.witness.seed);
  assert.equal(enemyV2SnapshotDigest({witness:pair.witness,
   combat:pair.combat,sources:pair.sources}),before,'never mutate frozen input');
  assert.equal(result.durationMs<=PARTY_EVENT_EQ2_TRAIT_V92_MAX_MS,true);
  assert.ok(result.events.some(e=>e.type==='combat_start'));
  assert.equal(result.enemies[0].definition.name,names[family]);
  assert.ok(result.events.every(e=>Number.isFinite(e.atMs)&&
   (e.amount===undefined||Number.isFinite(e.amount))));
  assert.ok(result.players.every(p=>
   Number.isFinite(p.damageDone)&&Number.isFinite(p.damageTaken)));
  const hits=result.enemies[0].triggeredPhases;
  assert.ok(!hits.includes(result.enemies[0].definition.phases![1].id)||
   hits.includes(result.enemies[0].definition.phases![0].id));
  if(hits.includes(result.enemies[0].definition.phases![0].id))phases70++;
  if(hits.includes(result.enemies[0].definition.phases![1].id))phases35++;
  const triggers=result.events.filter(e=>e.type==='equipment_trait_trigger');
  traitEvents+=triggers.length;
  const reflect=triggers.filter(e=>e.abilityId==='V2_EQUIPMENT_TRAIT:reflect_damage_affix'||
   e.abilityId==='V2_EQUIPMENT_TRAIT:thornbound_riposte');
  totalReflect+=reflect.length;
  // Shared 0.1% boss max HP per 5 s across defenders, not per defender.
  for(const event of reflect){
   const last5s=reflect.filter(e=>e.atMs<=event.atMs&&
    event.atMs-e.atMs<5000);
   const amount=last5s.reduce((sum,e)=>sum+(e.amount??0),0);
   assert.ok(amount<=result.enemies[0].definition.stats.maxHp*.001+.001,
    'shared boss reflect budget cannot be bypassed by a party');
  }
  const row=rows[family+':'+difficulty]??={
   scenarios:0,victories:0,wipes:0,timeouts:0,
   durationMs:0,damageTaken:0,traitEvents:0,
  };
  row.scenarios++;row.durationMs+=result.durationMs;row.traitEvents+=triggers.length;
  row.damageTaken+=result.players.reduce((n,p)=>n+p.damageTaken,0);
  if(result.reason==='victory')row.victories++;
  if(result.reason==='wipe'){row.wipes++;losses++;}
  if(result.reason==='timeout'){row.timeouts++;timeouts++;}
  rows[family+':'+difficulty]=row;
  scenarios++;
 }
assert.equal(scenarios,144);
assert.equal(Object.keys(rows).length,12);
assert.ok(phases35<=phases70);
assert.ok(traitEvents>0,'must execute at least one REAL equipment trait hook');
// A matched optional no-trait equipment configuration retains canonical party
// boss mechanics but cannot fabricate a trait event.
for(const family of families){
 const clean=fixture(family,'standard',4,1,false);
 const result=simulateFrozenPartyEventEquipmentV92(clean,true);
 assert.equal(result.events.filter(e=>e.type==='equipment_trait_trigger').length,0);
 baselineEvents+=result.events.length;
}
// Every caller must be refused unless independently authenticated, versioned
// and bound to the frozen account/character/item snapshot.
const original=fixture('broken_caravan','standard',4,1);
for(const extension of [
 {synchronization:{mode:'party_event'}},
 {aiPolicy:'tactical'},
 {initialPlayerState:{}},
 {enemyDamageProfile:'qmode-v1'},
 {futureEngineAuthority:{enabled:true}},
]){
 let calls=0;
 denied(()=>simulateFrozenPartyEventEquipmentV92({
  ...original,combat:{...original.combat,...extension} as CombatInput,
  ports:{verifyPersisted:()=>{calls++;return true;}},
 },true),'party_equipment_snapshot_mismatch');
 assert.equal(calls,0,'unsupported engine fields must fail before verifier');
}

denied(()=>simulateFrozenPartyEventEquipmentV92(original),
 'party_event_v92_unreleased');
denied(()=>simulateFrozenPartyEventEquipmentV92({
 ...original,ports:{verifyPersisted:()=>false}},true),
 'persisted_ledger_not_verified');
denied(()=>simulateFrozenPartyEventEquipmentV92({
 ...original,combat:{...original.combat,seed:'FORGED'}},true),
 'party_equipment_snapshot_mismatch');
denied(()=>simulateFrozenPartyEventEquipmentV92({
 ...original,sources:[{...original.sources[0],
  characterId:'QA_CHAR_FORGED'},...original.sources.slice(1)]},true),
 'party_equipment_snapshot_mismatch');
denied(()=>simulateFrozenPartyEventEquipmentV92({
 ...original,sources:[{...original.sources[0],
  reflectDamagePct:80},...original.sources.slice(1)]},true),
 'combat_v2_equipment_trait_invalid_persisted_source');
denied(()=>simulateFrozenPartyEventEquipmentV92({
 ...original,sources:[{...original.sources[0],
  traits:[{instanceId:'QA_COPY_0',traitId:'thornbound_riposte'},
   {instanceId:'QA_COPY_0',traitId:'sword_dance'}]},
  ...original.sources.slice(1)]},true),
 'combat_v2_equipment_trait_trait_not_owned_selected_or_supported');
denied(()=>simulateFrozenPartyEventEquipmentV92({
 ...original,witness:{...original.witness,mode:'legacy' as 'new-run-only'}},true),
 'invalid_frozen_new_run_witness');
denied(()=>simulateFrozenPartyEventEquipmentV92({
 ...original,combat:{...original.combat,
  initialPlayerState:{QA_V92_ACTOR_0:{hp:1,downed:false,
   cooldownRemainingMs:{},basicAttackRemainingMs:0}}}},true),
 'party_equipment_snapshot_mismatch');
denied(()=>simulateFrozenPartyEventEquipmentV92({
 ...original,combat:{...original.combat,
  enemies:[{...original.combat.enemies[0],name:'FAKE BOSS'}]}},true),
 'untrusted_or_unbounded_v90_boss');
// V94: off-budget attacks were already denied; these within-budget edits
// used to pass. Every bit of the authored V90 kit must now be canonical.
// A copied physical item identity across actors is invalid even with a permissive
// QA persistence callback. A distinct item template is not the custody key.
for(const size of [2,3,4]){
 const scope=fixture('broken_caravan','standard',size,1);
let verifierCalls=0;
 const reused=scope.sources.map((row,i)=>i===1?{
  ...row,ownedEquippedInstanceIds:[...row.ownedEquippedInstanceIds,scope.sources[0]!.ownedEquippedInstanceIds[0]!],
 }:row);
 denied(()=>simulateFrozenPartyEventEquipmentV92({
  ...scope,sources:reused,ports:{verifyPersisted:()=>{verifierCalls++;return true;}},
 },true),'duplicate_party_equipment_copy');
 assert.equal(verifierCalls,0,'duplicate physical copy rejected before persistence');
}
const canonicalBoss=original.combat.enemies[0];
for(const changed of [
 {...canonicalBoss,stats:{...canonicalBoss.stats,accuracy:751}},
 {...canonicalBoss,abilities:[
  {...canonicalBoss.abilities[0],cooldownMs:14250},
  ...canonicalBoss.abilities.slice(1)]},
 {...canonicalBoss,phases:[
  {...canonicalBoss.phases![0],effects:[{kind:'shield' as const,flat:1}]},
  ...canonicalBoss.phases!.slice(1)]},
 {...canonicalBoss,tags:[...(canonicalBoss.tags??[]),'extra:untrusted']},
])denied(()=>simulateFrozenPartyEventEquipmentV92({
 ...original,combat:{...original.combat,enemies:[changed]},
},true),'noncanonical_v90_boss_kit');
// V95 is strictly a QA evidence envelope — no minted certificates, claims,
// Sigils, XP, Gold, items or Inbox rows. Replay must be stable.
assert.equal(PARTY_EVENT_RESULT_AUDIT_V95_RELEASED,false);
const reviewResult=simulateFrozenPartyEventEquipmentV92(original,true);
// Real engine visual projections, separate from the existing receipt and ledger.
for(const size of [2,3,4]){
 const pair=fixture('broken_caravan','standard',size,1);
 const visual=reviewPartyEventVisualReplayV2(pair,pair.witness.roster[0].accountId,true);
 assert.equal(visual.mode,'party_event');assert.equal(visual.claimable,false);assert.equal(visual.rewardGranted,false);
 assert.equal(visual.actors.length,size+1);assert.equal(visual.focusActorId,'ally-1');
 assert.ok(visual.events.length>0);assert.equal(visual.finalStates.length,size+1);
 assert.ok(visual.stateFrames&&visual.stateFrames.length>0);assert.equal(visual.stateFrames[0].atMs,0);assert.equal(visual.stateFrames.at(-1)?.atMs,visual.durationMs);
 assert.ok(visual.events.every(e=>visual.actors.some(a=>a.id===e.actorId)&&(!e.targetId||visual.actors.some(a=>a.id===e.targetId))));
 assert.ok(!JSON.stringify(visual).includes('QA_ACCOUNT_'));assert.ok(!JSON.stringify(visual).includes('QA_CHAR_'));
}
denied(()=>reviewPartyEventVisualReplayV2(original,'unknown',true),'viewer_not_in_roster');
denied(()=>reviewPartyEventVisualReplayV2(original,original.witness.roster[0].accountId),'disabled');
const ownedFixture=fixture('broken_caravan','standard',3,1);
// Fixture's order is tank/support/damage; the owned roster is tank/damage/support.
const orderedIndices=[0,2,1];
const ownedCombat:CombatInput={...ownedFixture.combat,players:orderedIndices.map(i=>ownedFixture.combat.players[i])};
const ownedSources=orderedIndices.map(i=>({...ownedFixture.sources[i],accountId:'QA_SINGLE_OWNER'}));
const ownedWitness:GuildOwnedRosterWitnessV2={source:'guild-owned-boss-review-v2',accountId:'QA_SINGLE_OWNER',guildId:'QA_GUILD',encounterId:'QA_OWNED_ENCOUNTER',revision:1,combatDigest:enemyV2SnapshotDigest(ownedCombat),roster:ownedSources.map(s=>({characterId:s.characterId,actorId:s.actorId,receiptRevision:s.revision,equipmentReceiptDigest:s.equipmentReceiptDigest}))};
const owned={witness:ownedWitness,combat:ownedCombat,sources:ownedSources,focusCharacterId:ownedSources[0].characterId,port:{verifyFrozen:(w:GuildOwnedRosterWitnessV2,s:readonly VerifiedV2EquipmentEffectSource[],d:string)=>d===enemyV2SnapshotDigest({witness:w,sources:s})}};
const ownedReplay=reviewGuildOwnedCombatV2(owned,true);
assert.equal(ownedReplay.mode,'guild_owned');assert.deepEqual(ownedReplay.actors.slice(0,3).map(a=>'role' in a?a.role:undefined),['tank','damage','support']);
assert.equal(ownedReplay.focusActorId,'ally-1');assert.ok(ownedReplay.events.length>0);
assert.equal(ownedReplay.claimable,false);assert.equal(ownedReplay.rewardGranted,false);
assert.ok(!JSON.stringify(ownedReplay).includes('QA_SINGLE_OWNER'));assert.ok(!JSON.stringify(ownedReplay).includes('QA_CHAR_'));
assert.deepEqual(reviewGuildOwnedCombatV2(owned,true),ownedReplay);
assert.ok(ownedReplay.stateFrames&&ownedReplay.stateFrames.length>1);
assert.equal(ownedReplay.stateFrames[0].atMs,0);assert.equal(ownedReplay.stateFrames.at(-1)?.atMs,ownedReplay.durationMs);
assert.ok(ownedReplay.stateFrames.every(f=>f.states.map((s:{actorId:string})=>s.actorId).join(',')==='ally-1,ally-2,ally-3,enemy-1'));
const captured:VisualStateFrameReviewV2[]=[];
const withFrames=simulateFrozenPartyEventEquipmentV92(original,true,captured);
assert.deepEqual(withFrames,reviewResult,'Visual capture must not alter canonical combat result');
assert.ok(captured.length>1);assert.equal(captured[0].atMs,0);assert.equal(captured.at(-1)?.atMs,withFrames.durationMs);
const secondCapture:VisualStateFrameReviewV2[]=[];simulateFrozenPartyEventEquipmentV92(original,true,secondCapture);
assert.equal(visualFrameDigestV2(captured),visualFrameDigestV2(secondCapture));
const manualFrames:VisualStateFrameReviewV2[]=[];const terminalActors=[...withFrames.players,...withFrames.enemies];
captureVisualStateFrameV2(manualFrames,0,terminalActors);captureVisualStateFrameV2(manualFrames,100,terminalActors);assert.equal(manualFrames.length,1);
captureVisualStateFrameV2(manualFrames,500,terminalActors);captureVisualStateFrameV2(manualFrames,500,terminalActors,true);assert.equal(manualFrames.length,2);
assert.equal(manualFrames[1].atMs,500);
denied(()=>reviewGuildOwnedCombatV2(owned),'unreleased');
denied(()=>reviewGuildOwnedCombatV2({...owned,focusCharacterId:'OTHER'},true),'scope_mismatch');
denied(()=>reviewGuildOwnedCombatV2({...owned,sources:[ownedSources[0],{...ownedSources[1],accountId:'OTHER'},ownedSources[2]]},true),'ownership_or_role_mismatch');
denied(()=>reviewGuildOwnedCombatV2({...owned,sources:[ownedSources[0],{...ownedSources[1],ownedEquippedInstanceIds:ownedSources[0].ownedEquippedInstanceIds},ownedSources[2]]},true),'duplicate_equipped_copy');
denied(()=>reviewGuildOwnedCombatV2({...owned,port:{verifyFrozen:()=>false}},true),'persisted_ledger_not_verified');
denied(()=>reviewGuildOwnedCombatV2({...owned,witness:{...ownedWitness,combatDigest:'f'.repeat(64)}},true),'scope_mismatch');
console.log('PASS: private engine-derived party and same-account three-character guild visual review; ownership, copy and frozen-source rejection');


// Nonpaying settlement transition tests use actual issued engine evidence.
const evidence=readIssuedGuildReviewEvidenceV2(ownedReplay);
assert.ok(evidence);assert.equal(readIssuedGuildReviewEvidenceV2(JSON.parse(JSON.stringify(ownedReplay))),undefined);
const weekScope={accountId:ownedWitness.accountId,guildId:ownedWitness.guildId,encounterId:ownedWitness.encounterId,weekKey:'QA_WEEK_1'};
const initialWeek:GuildWeekReviewStateV2={scope:weekScope,eligible:true,open:true,bossMaxHp:evidence.bossMaxHp,bossRemainingHp:Math.min(25,evidence.bossMaxHp),contribution:0,attemptsUsed:0,attempts:[]};
const req={scope:weekScope,requestId:'QA_ATTEMPT_1',combatDigest:ownedWitness.combatDigest};
denied(()=>reserveGuildWeeklyReviewV2(initialWeek,req),'unreleased');
const reserved=reserveGuildWeeklyReviewV2(initialWeek,req,true);
assert.equal(reserved.state.attemptsUsed,1);assert.equal(initialWeek.attemptsUsed,0);
assert.equal(reserveGuildWeeklyReviewV2(reserved.state,req,true).newlyReserved,false);
denied(()=>reserveGuildWeeklyReviewV2(reserved.state,{...req,requestId:'QA_DUPLICATE'},true),'combat_already_reserved');
denied(()=>reserveGuildWeeklyReviewV2(reserved.state,{...req,requestId:'QA_SECOND',combatDigest:'a'.repeat(64)},true),'attempt_in_progress');
denied(()=>settleGuildWeeklyReviewV2(reserved.state,req.requestId,JSON.parse(JSON.stringify(ownedReplay)),true),'unverified_outcome');
const settled=settleGuildWeeklyReviewV2(reserved.state,req.requestId,ownedReplay,true);
const credited=Math.min(initialWeek.bossRemainingHp,Math.floor(evidence.bossMaxHp-evidence.bossFinalHp));
assert.equal(settled.receipt.creditedDamage,credited);assert.equal(settled.state.contribution,credited);assert.equal(settled.state.bossRemainingHp,initialWeek.bossRemainingHp-credited);
assert.equal(settled.state.attemptsUsed,1);
assert.equal(settleGuildWeeklyReviewV2(settled.state,req.requestId,ownedReplay,true).newlySettled,false);
denied(()=>reserveGuildWeeklyReviewV2(settled.state,{...req,requestId:'QA_DUPLICATE'},true),'combat_already_reserved');
const capState={...initialWeek,attemptsUsed:3};
denied(()=>reserveGuildWeeklyReviewV2(capState,req,true),'attempt_cap');
denied(()=>reserveGuildWeeklyReviewV2({...initialWeek,open:false},req,true),'unavailable');
denied(()=>reserveGuildWeeklyReviewV2({...initialWeek,bossRemainingHp:0},req,true),'unavailable');
assert.equal(reserveGuildWeeklyReviewV2({...reserved.state,open:false},req,true).newlyReserved,false);
console.log('PASS: nonpaying weekly account cap, idempotent retry, issued-result binding and shared HP clipping');

const reviewInput={...original,result:reviewResult};
const review=reviewPartyEventCombatResultV95(reviewInput,true);
assert.deepEqual(review,reviewPartyEventCombatResultV95(reviewInput,true));
assert.equal(review.independentlyCertified,false);
assert.equal(review.claimable,false);
assert.equal(review.rewardGranted,false);
assert.equal(review.contributions.length,4);
assert.equal(review.reason,reviewResult.reason);
assert.equal(review.reviewDigest.length,64);
const tamperedOutcome={...reviewResult,
 players:[{...reviewResult.players[0],damageDone:
  reviewResult.players[0].damageDone+1},...reviewResult.players.slice(1)]};
const changedReview=reviewPartyEventCombatResultV95({
 ...reviewInput,result:tamperedOutcome,
},true);
assert.notEqual(changedReview.reviewDigest,review.reviewDigest);
denied(()=>reviewPartyEventCombatResultV95({
 ...reviewInput,sources:[{...original.sources[0],
  characterId:'FOREIGN_CHARACTER'},...original.sources.slice(1)],
},true),'source_witness_mismatch');
denied(()=>reviewPartyEventCombatResultV95({
 ...reviewInput,result:{...reviewResult,durationMs:90001},
},true),'invalid_result_or_timeline');
denied(()=>reviewPartyEventCombatResultV95(reviewInput),
 'party_event_v95_unreleased');
// V96 must deterministically replay the exact frozen source before audit.
const replayedReview=reviewFrozenPartyEventReplayV96(original,true);
assert.equal(replayedReview.identicalReplay,true);
assert.equal(replayedReview.replayCount,2);
assert.equal(replayedReview.independentlyCertified,false);
assert.equal(replayedReview.claimable,false);
assert.equal(replayedReview.rewardGranted,false);
assert.equal(replayedReview.audit.reviewDigest,review.reviewDigest);
let verifierCalls=0;
denied(()=>reviewFrozenPartyEventReplayV96({
 ...original,ports:{verifyPersisted:()=>verifierCalls++===0},
},true),'persisted_ledger_not_verified');
denied(()=>reviewFrozenPartyEventReplayV96(original),
 'party_event_v96_unreleased');
const env=process.env.NODE_ENV;
try{
 process.env.NODE_ENV='production';
 denied(()=>simulateFrozenPartyEventEquipmentV92(original,true),
  'party_event_v92_unreleased');
}finally{process.env.NODE_ENV=env}
// V97 fake-only serializable transaction. This does not certify actual
// PostgreSQL SERIALIZABLE behavior, row locks, auth, or reward settlements.
async function testNonpayingLedgerV97():Promise<void>{
 const saved=new Map<string,NonpayingReviewReceiptV97>();
 const locks=new Map<string,Promise<void>>();
 let failInsert=false;
 let mutateInsert=false;
 let readbackFault:'none'|'missing'|'incorrect'='none';
 const store:ReviewLedgerStoreV97={
  async transact<T>(key:string,fn:(tx:{
   read:(key:string)=>Promise<NonpayingReviewReceiptV97|null>;
   insert:(r:NonpayingReviewReceiptV97)=>Promise<void>;
  })=>Promise<T>):Promise<T>{
   const previous=locks.get(key)??Promise.resolve();
   let unlock:()=>void=()=>{};
   const released=new Promise<void>(resolve=>{unlock=resolve;});
   locks.set(key,previous.then(()=>released));
   await previous;
   // Stage only this encounter's row. Copying/replacing the entire map
   // under a per-key lock loses unrelated commits when two keys overlap.
   let pending=saved.get(key)??null;
   try{
    let inserted=false;
    const value=await fn({
     read:async k=>{
      assert.equal(k,key,'read must stay inside transaction key');
      const row=pending;
      if(inserted&&readbackFault==='missing')return null;
      if(inserted&&readbackFault==='incorrect'&&row)
       return {...row,eventId:'QA_CORRUPTED_READBACK'};
      return row;
     },
     insert:async receipt=>{
      if(mutateInsert)Object.assign(receipt,{eventId:'QA_MUTATED_INSERT'});
      assert.equal(receipt.key,key,'insert must stay inside transaction key');
      assert.equal(pending,null,'cannot overwrite existing receipt');
      pending=receipt;
      inserted=true;
      if(failInsert){failInsert=false;throw Error('qa_insert_fault');}
     },
    });
    if(inserted&&pending!==null)saved.set(key,pending);
    return value;
   }finally{unlock();}
  },
 };
 assert.equal(saved.size,0);
 // Fabricated evidence cannot win the very first insert, even if all
 // digest strings look valid and every nonpaying flag is correct.
 const cloned=structuredClone(replayedReview);
 await assert.rejects(recordNonpayingPartyReviewV97({replay:cloned,store},true),/invalid_replay_source/);
 const originalDigest=replayedReview.audit.reviewDigest;
 Object.assign(replayedReview.audit,{reviewDigest:'f'.repeat(64)});
 try{
  await assert.rejects(recordNonpayingPartyReviewV97({replay:replayedReview,store},true),/invalid_replay_source/);
 }finally{Object.assign(replayedReview.audit,{reviewDigest:originalDigest});}
 assert.equal(saved.size,0);
 mutateInsert=true;
 await assert.rejects(recordNonpayingPartyReviewV97({replay:replayedReview,store},true),/incorrect_readback/);
 assert.equal(saved.size,0,'adapter mutation must not change expected receipt');
 mutateInsert=false;
 failInsert=true;
 await assert.rejects(recordNonpayingPartyReviewV97({
  replay:replayedReview,store,
 },true),/qa_insert_fault/);
 assert.equal(saved.size,0,'failed insert must roll back in QA store');
 for(const fault of ['missing','incorrect'] as const){
  readbackFault=fault;
  await assert.rejects(recordNonpayingPartyReviewV97({
   replay:replayedReview,store,
  },true),new RegExp('party_event_v97_'+fault+'_readback'));
  assert.equal(saved.size,0,'readback rejection must roll back in QA store: '+fault);
 }
 readbackFault='none';
 const [winner,replayer]=await Promise.all([
  recordNonpayingPartyReviewV97({replay:replayedReview,store},true),
  recordNonpayingPartyReviewV97({replay:replayedReview,store},true),
 ]);
 assert.equal(Number(winner.newlyRecorded)+Number(replayer.newlyRecorded),1);
 assert.deepEqual(winner.receipt,replayer.receipt);
 assert.equal(saved.size,1);
 assert.equal(winner.receipt.rewardGranted,false);
 assert.equal(winner.receipt.claimable,false);
 const ackLostRetry=await recordNonpayingPartyReviewV97({
  replay:replayedReview,store,
 },true);
 assert.equal(ackLostRetry.newlyRecorded,false);
 assert.deepEqual(ackLostRetry.receipt,winner.receipt);
 // Re-executing the same frozen encounter can recover the same receipt
 // using fresh process-local evidence rather than a serialized token.
 const fresh=reviewFrozenPartyEventReplayV96(original,true);
 const freshRetry=await recordNonpayingPartyReviewV97({replay:fresh,store},true);
 assert.equal(freshRetry.newlyRecorded,false);
 assert.deepEqual(freshRetry.receipt,winner.receipt);
 // Two separately issued QA replays can still disagree on event scope.
 const conflicting=reviewFrozenPartyEventReplayV96({
  ...original,witness:{...original.witness,eventId:'QA_WRONG_EVENT'},
 },true);
 await assert.rejects(recordNonpayingPartyReviewV97({replay:conflicting,store},true),/conflicting_replay/);
 const forgedReplay={...replayedReview,audit:{
  ...replayedReview.audit,reviewDigest:'f'.repeat(64),
 }};
 await assert.rejects(recordNonpayingPartyReviewV97({
  replay:forgedReplay,store,
 },true),/invalid_replay_source/);
 const reusedEncounter={...replayedReview,audit:{
  ...replayedReview.audit,eventId:'QA_WRONG_EVENT',
 }};
 await assert.rejects(recordNonpayingPartyReviewV97({
  replay:reusedEncounter,store,
 },true),/invalid_replay_source/);
 await assert.rejects(recordNonpayingPartyReviewV97({
  replay:replayedReview,store,
 }),/party_event_v97_unreleased/);
 assert.equal(saved.size,1);
 // Receipt objects are deliberately mutable in this test adapter. Neither
 // a newly recorded response nor a retry may alias the stored row/array.
 const storedBefore=structuredClone(saved.get(winner.receipt.key)!);
 for(const response of [winner,replayer,ackLostRetry,freshRetry]){
  Object.assign(response.receipt,{eventId:'QA_CALLER_MUTATION'});
  (response.receipt.accountIds as string[])[0]='QA_CALLER_ACCOUNT';
  assert.deepEqual(saved.get(storedBefore.key),storedBefore);
 }
 const cleanRetry=await recordNonpayingPartyReviewV97({replay:fresh,store},true);
 assert.equal(cleanRetry.newlyRecorded,false);
 assert.deepEqual(cleanRetry.receipt,storedBefore);
 // Different encounter keys can execute concurrently without replacing
 // unrelated rows. Both first writes must survive and both retries recover.
 const otherReplays=['QA_V97_DISTINCT_A','QA_V97_DISTINCT_B'].map(encounterId=>
  reviewFrozenPartyEventReplayV96({
   ...original,witness:{...original.witness,encounterId},
  },true));
 const otherResults=await Promise.all(otherReplays.map(replay=>
  recordNonpayingPartyReviewV97({replay,store},true)));
 assert.equal(otherResults.filter(r=>r.newlyRecorded).length,2);
 assert.notEqual(otherResults[0].receipt.key,otherResults[1].receipt.key);
 assert.equal(saved.size,3,'parallel distinct encounter commits must all survive');
 assert.deepEqual(saved.get(storedBefore.key),storedBefore);
 for(let i=0;i<otherReplays.length;i++){
  const retried=await recordNonpayingPartyReviewV97({replay:otherReplays[i],store},true);
  assert.equal(retried.newlyRecorded,false);
  assert.deepEqual(retried.receipt,otherResults[i].receipt);
  assert.equal(retried.receipt.claimable,false);
  assert.equal(retried.receipt.rewardGranted,false);
 }
 // A store's return value alone cannot claim the callback succeeded.
 const executeBad=(adapter:ReviewLedgerStoreV97)=>recordNonpayingPartyReviewV97({replay:fresh,store:adapter},true);
 const skipped:ReviewLedgerStoreV97={
  async transact<T>():Promise<T>{return {receipt:storedBefore,newlyRecorded:false} as unknown as T;}
 };
 await assert.rejects(executeBad(skipped),/invalid_transaction_execution/);
 const substituted:ReviewLedgerStoreV97={
  async transact<T>(key:string,fn:(tx:ReviewLedgerTransactionV97)=>Promise<T>):Promise<T>{
   const value=await store.transact(key,fn);
   return {...value,receipt:{...storedBefore,eventId:'QA_SUBSTITUTED'}} as T;
  }
 };
 await assert.rejects(executeBad(substituted),/incorrect_transaction_result/);
 const wrongFlag:ReviewLedgerStoreV97={
  async transact<T>(key:string,fn:(tx:ReviewLedgerTransactionV97)=>Promise<T>):Promise<T>{
   const value=await store.transact(key,fn);
   return {...value,newlyRecorded:true} as T;
  }
 };
 await assert.rejects(executeBad(wrongFlag),/invalid_transaction_execution/);
 const swallowed:ReviewLedgerStoreV97={
  async transact<T>(_key:string,fn:(tx:ReviewLedgerTransactionV97)=>Promise<T>):Promise<T>{
   try{await fn({read:async()=>({...storedBefore,eventId:'QA_CONFLICT'}),insert:async()=>{throw Error('unexpected_insert');}});}
   catch{return {receipt:storedBefore,newlyRecorded:false} as unknown as T;}
   throw Error('expected_callback_failure');
  }
 };
 await assert.rejects(executeBad(swallowed),/invalid_transaction_execution/);
 const repeated:ReviewLedgerStoreV97={
  async transact<T>(key:string,fn:(tx:ReviewLedgerTransactionV97)=>Promise<T>):Promise<T>{
   const value=await store.transact(key,fn);
   try{await store.transact(key,fn);}catch{/* deliberately broken adapter */}
   return value;
  }
 };
 await assert.rejects(executeBad(repeated),/invalid_transaction_execution/);
 assert.equal(saved.size,3);
 assert.deepEqual(saved.get(storedBefore.key),storedBefore);
 console.log('PARTY_EVENT_V97_TRANSACTION_RESULT_FENCE_PASS');
 console.log('PARTY_EVENT_V97_DISTINCT_KEY_AND_DETACHED_RECEIPT_PASS');
 console.log('PARTY_EVENT_V96_V97_NONPAYING_REPLAY_LEDGER_PASS');
}
void testNonpayingLedgerV97().catch(error=>{
 console.error(error);
 process.exitCode=1;
});
console.log('PARTY_EVENT_V92_EQ2_TRAIT_MATRIX='+JSON.stringify({
 releaseReady:false,qaOnly:true,scenarios,traitEvents,totalReflect,
 phases70,phases35,losses,timeouts,baselineEvents,
 sample:'level-25 synthetic actor/gear fixtures, real V2 trait engine, 90s',
 rows,
}));
