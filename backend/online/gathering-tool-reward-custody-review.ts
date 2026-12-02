/** Hidden ownership-bound gathering handoff. Only a privileged future
 * storage reader can authenticate a start/claim snapshot. No live route,
 * persistence, reward grant, or change to the existing reward reducer. */
import type {GameState} from '../../apps/mobile/src/core/types';
import {reviewGatheringToolCustody} from '../../apps/mobile/src/core/gathering-tool-custody-review';
import {reviewCumulativeTools,type FrozenCumulativeToolsReview} from '../../apps/mobile/src/core/gathering-tool-cumulative-review';
import {activityLoadoutSnapshotDigest as digest} from './activity-loadout-reservation-review';
import {reviewGatheringSettlementV2,type FrozenGatheringRateReview} from './gathering-speed-settlement-review';
type Scope={accountId:string;characterId:string;activityId:string;skill:'mining'|'woodcutting'|'fishing';targetId:string;startedAtMs:number;startRevision:number};
type Evidence={scope:Scope;ownedCharacterIds:readonly string[];tools:FrozenCumulativeToolsReview;startStateDigest:string};
type StartInput={scope:Scope;state:GameState;ownedCharacterIds:readonly string[];verifyStart:(scope:Readonly<Scope>,stateDigest:string,rosterDigest:string)=>boolean};
const fail=(why:string):never=>{throw Error('tool_reward_custody_'+why);};
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9:_-]{1,180}$/.test(x);
function checkScope(scope:Scope,state:GameState){
 if(!scope||![scope.accountId,scope.characterId,scope.activityId,scope.targetId].every(id)||
  !['mining','woodcutting','fishing'].includes(scope.skill)||
  !Number.isSafeInteger(scope.startRevision)||scope.startRevision<1||
  !Number.isSafeInteger(scope.startedAtMs)||scope.startedAtMs<0||
  state.character?.id!==scope.characterId||state.activity?.kind!==scope.skill||
  state.activity.targetId!==scope.targetId||state.activity.startedAtMs!==scope.startedAtMs)
  fail('scope');
}
function deriveSlots(state:GameState,scope:Scope,owned:readonly string[]){
 const audit=reviewGatheringToolCustody(state,owned,true);
 const active=(x:{place:string;characterId:string|null;skill?:string})=>x.place==='active'&&x.characterId===scope.characterId&&x.skill===scope.skill;
 const rows=[
  ...audit.exactCopies.filter(active).map(x=>{
   // Earlier reward policy explicitly requires original crafter=holder.
   // Preserve the immutable roll and deny cross-character bonuses until an
   // independent ownership/eligibility policy is approved.
   if(x.roll.ownerCharacterId!==scope.characterId)fail('cross_character_roll_pending');
   return {tier:x.tier!,slot:{itemId:x.itemId,instanceId:x.instanceId!,roll:x.roll}};
  }),
  ...audit.legacyCopies.filter(active).map(x=>({tier:x.tier!,slot:{itemId:x.itemId}})),
 ].sort((a,b)=>a.tier-b.tier);
 return rows.map(x=>x.slot);
}
function createTools(scope:Scope,activeSlots:FrozenCumulativeToolsReview['activeSlots'],startStateDigest:string,owned:readonly string[]):FrozenCumulativeToolsReview{
 const policy='current-cumulative-tools-v1' as const;
 return {policy,activeSlots:structuredClone(activeSlots),receiptDigest:digest({policy,scope,activeSlots,startStateDigest,ownedCharacterIds:owned})};
}
export function reviewOwnedToolStart(input:StartInput,qaEnabled=false){
 if(qaEnabled!==true||process.env.NODE_ENV==='production')fail('disabled');
 const {scope,state,ownedCharacterIds}=input;
 checkScope(scope,state);
 if(state.activity!.lastClaimAtMs!==scope.startedAtMs)fail('not_start_boundary');
 const sourceDigest=digest(state),scopeDigest=digest(scope),rosterDigest=digest(ownedCharacterIds);
 const owned=[...ownedCharacterIds].sort(),frozenScope=structuredClone(scope);
 const slots=deriveSlots(state,frozenScope,owned);
 const tools=createTools(frozenScope,slots,sourceDigest,owned);
 reviewCumulativeTools(state,scope.skill,tools);
 if(typeof input.verifyStart!=='function'||input.verifyStart(Object.freeze({...frozenScope}),sourceDigest,digest(owned))!==true||
  digest(state)!==sourceDigest||digest(scope)!==scopeDigest||digest(ownedCharacterIds)!==rosterDigest)
  fail('unverified_start');
 const evidence:Evidence={scope:frozenScope,ownedCharacterIds:owned,tools,startStateDigest:sourceDigest};
 return {evidence,evidenceDigest:digest(evidence),canCommit:false as const,rewardGranted:false as const,releaseReady:false as const};
}
export function reviewOwnedToolSettlement(input:{
 state:GameState;nowMs:number;sourceRevision:number;start:Evidence;
 frozen:FrozenGatheringRateReview;
 verifyPersistedStart:(evidenceDigest:string)=>boolean;
 verifyPersistedClaim:(accountId:string,sourceRevision:number,stateDigest:string,frozenDigest:string)=>boolean;
},qaEnabled=false){
 if(qaEnabled!==true||process.env.NODE_ENV==='production')fail('disabled');
 const {state,start,frozen,sourceRevision}=input;
 if(!start||!frozen)fail('scope');
 checkScope(start.scope,state);
 const scope=start.scope;
 if(!Number.isSafeInteger(sourceRevision)||sourceRevision<scope.startRevision||
  frozen.accountId!==scope.accountId||frozen.characterId!==scope.characterId||frozen.activityId!==scope.activityId||
  frozen.skill!==scope.skill||frozen.targetId!==scope.targetId||frozen.startedAtMs!==scope.startedAtMs||
  frozen.cumulativeTools!==undefined||!/^[a-f0-9]{64}$/.test(start.startStateDigest))fail('scope');
 const startDigest=digest(start),stateDigest=digest(state),frozenDigest=digest(frozen);
 const currentSlots=deriveSlots(state,scope,start.ownedCharacterIds);
 const expected=createTools(scope,currentSlots,start.startStateDigest,start.ownedCharacterIds);
 // Active tool identities and immutable rolls must match exactly; reserve,
 // bank, and unrelated character tools cannot contribute to this activity.
 if(digest(expected)!==digest(start.tools))fail('changed_active_tools');
 if(typeof input.verifyPersistedStart!=='function'||input.verifyPersistedStart(startDigest)!==true||
  digest(start)!==startDigest||digest(state)!==stateDigest||digest(frozen)!==frozenDigest)fail('unverified_start');
 const snapshot:FrozenGatheringRateReview={...structuredClone(frozen),cumulativeTools:structuredClone(expected)};
 const result=reviewGatheringSettlementV2({accountId:scope.accountId,state,nowMs:input.nowMs,sourceRevision,frozen:snapshot,
  verifyPersisted:input.verifyPersistedClaim});
 if(digest(start)!==startDigest||digest(state)!==stateDigest||digest(frozen)!==frozenDigest)fail('source_mutated');
 return {...result,startEvidenceDigest:startDigest,verifiedActiveToolCount:currentSlots.length,canCommit:false as const};
}
