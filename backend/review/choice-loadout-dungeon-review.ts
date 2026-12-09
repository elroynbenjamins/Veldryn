/** Private live dungeon candidate. Reuse committed ready-check loadouts and
 * the real account/equipment projection; no public route, new matchmaking,
 * reward credit or Q-Mode balance change. A trusted repository must pin the
 * roster and every room result before these helpers may be used for replay. */
import {deriveOnlineCoopLoadout} from '../online/coop-loadout';
import {resolveAndFreezeLoadout,type FrozenLoadoutSnapshot} from '../src/server/coop/loadout-snapshots';
import type {ReadyCheckRecord} from '../src/server/coop/ready-checks';
import {projectFrozenChoiceLiveEquipmentV2} from './choice-loadout-live-equipment';
import {enemyV2SnapshotDigest as digest} from '../src/server/combat/v2/enemy-engine-authority';
import {prepareChoicePartyRoomReviewV2,type ChoicePlayerSource,type ChoiceEnemySource,type ChoicePartyNormalizationV2} from '../src/server/combat/v2/choice-progression-engine-authority';
import {issueChoicePartySyncReviewV2} from '../src/server/combat/v2/party-sync-authority';
import {reviewPartyV2RunBinding} from '../src/server/combat/v2/party-dungeon-persistence-review';
import {simulateCombatWithServerAuthoritiesV2,persistentPlayerState} from '../src/server/combat/engine-v2-review';
import type {LockedChoiceGameV2,LockedChoiceEncounterV2} from '../src/server/combat/v2/choice-loadout-sql-review';
import type {GameState} from '../../apps/mobile/src/core/types';
import type {CombatInput,CombatantDefinition,PersistentActorState} from '../src/server/combat/types';

const fail=(code:string):never=>{throw Error('choice_dungeon_review_'+code);};
const enabled=(review:boolean)=>{if(review!==true||process.env.NODE_ENV==='production')fail('disabled');};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(s);
const hash=(s:unknown):s is string=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const detached=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
type Member={accountId:string;characterId:string;choiceDigest:string;equipmentDigest:string;source:ChoicePlayerSource;actor:CombatantDefinition;normalization:ChoicePartyNormalizationV2;loadout:FrozenLoadoutSnapshot};
export type ChoiceDungeonRosterReviewV2={schema:'choice-dungeon-roster-review-v1';runId:string;readyCheck:ReadyCheckRecord;syncLevel:number;members:Member[];digest:string};
type FreezeMember={game:LockedChoiceGameV2;choice:LockedChoiceEncounterV2};
export function freezeChoiceDungeonRosterReviewV2(input:{runId:string;readyCheck:ReadyCheckRecord;members:readonly FreezeMember[];minLevel:number;minCombatPower?:number;syncLevel:number},reviewOnly=false):ChoiceDungeonRosterReviewV2{
 enabled(reviewOnly);
 const {runId,readyCheck:check,syncLevel}=input;
 if(!id(runId)||!check||check.status!=='committed'||check.roster.length!==4||input.members.length!==4||!check.roster.every(m=>check.accepts[m.accountId]===true)||
  new Set(check.roster.map(m=>m.accountId)).size!==4||new Set(check.roster.map(m=>m.characterId)).size!==4)return fail('ready_check');
 const members=check.roster.map(ready=>{
  const matches=input.members.filter(m=>m.choice.accountId===ready.accountId&&m.choice.characterId===ready.characterId);
  if(matches.length!==1)return fail('member');
  const {game,choice}=matches[0];
  if(choice.reservationId!==runId||choice.selected.source.actorId!==ready.characterId||!hash(choice.digest))return fail('choice_scope');
  const projection=projectFrozenChoiceLiveEquipmentV2(game,choice,ready.accountId);
  const record=deriveOnlineCoopLoadout(ready.accountId,game.state as GameState,Number(game.revision));
  const loadout=resolveAndFreezeLoadout({accountId:ready.accountId,characterId:ready.characterId,loadoutId:ready.loadoutId,expectedRevision:ready.loadoutRevision,minLevel:input.minLevel,minCombatPower:input.minCombatPower,syncLevel,repository:{getOwnedLoadout:(account,character,loadoutId)=>account===record.accountId&&character===record.characterId&&loadoutId===record.loadoutId?record:undefined}});
  if(loadout.snapshotHash!==ready.loadoutSnapshotHash||loadout.readiness.role!==projection.actor.role)return fail('loadout_changed_since_ready');
  return {accountId:ready.accountId,characterId:ready.characterId,choiceDigest:choice.digest,equipmentDigest:projection.evidenceDigest,source:projection.source,actor:projection.actor,normalization:{actorId:projection.actor.id,calibrationLevel:record.combatScalingLevel??record.characterLevel,syncLevel},loadout};
 });
 const body={schema:'choice-dungeon-roster-review-v1' as const,runId,readyCheck:detached(check),syncLevel,members:detached(members)};
 return {...body,digest:digest(body)};
}
type RoomRequest={nodeId:string;encounterRevision:number;stateRevision:number;contentVersion:string;balanceVersion:string;encounter:Omit<CombatInput,'players'|'initialPlayerState'>;enemies:readonly ChoiceEnemySource[]};
export type ChoiceDungeonRoomReceiptV2={schema:'choice-dungeon-room-review-v1';runId:string;rosterDigest:string;nodeId:string;encounterRevision:number;stateRevision:number;inputDigest:string;effectDigest:string;previousReceiptDigest:string|null;victory:boolean;reason:string;durationMs:number;eventDigest:string;carry:Record<string,PersistentActorState>;digest:string};
type Proof={rosterDigest:string;previousReceiptDigest:string|null;roomDigest:string;compiledDigest:string;effectDigest:string;normalizationDigest:string};
export function validateChoiceDungeonRosterReviewV2(roster:ChoiceDungeonRosterReviewV2){
 const {digest:hashValue,...body}=roster;
 if(roster.schema!=='choice-dungeon-roster-review-v1'||!hash(hashValue)||digest(body)!==hashValue||!id(roster.runId)||roster.members.length!==4)return fail('roster_integrity');
 for(const m of roster.members){
  if(m.accountId!==m.source.accountId||m.characterId!==m.source.characterId||m.actor.id!==m.source.actorId||m.actor.id!==m.characterId||m.normalization.actorId!==m.actor.id||m.normalization.syncLevel!==roster.syncLevel||!hash(m.choiceDigest)||!hash(m.equipmentDigest)||m.loadout.accountId!==m.accountId||m.loadout.characterId!==m.characterId||!m.loadout.readiness.ready)return fail('member_integrity');
 }
}
/** Trusted proof must verify the persisted roster, selected node, state
 * revision and previous committed result. Receipt is a proposal, NOT a CAS. */
export function simulateChoiceDungeonRoomReviewV2(rosterInput:ChoiceDungeonRosterReviewV2,requestInput:RoomRequest,previousInput:ChoiceDungeonRoomReceiptV2|null,verify:(proof:Proof)=>boolean,reviewOnly=false){
 enabled(reviewOnly);if(typeof verify!=='function')return fail('proof');
 const roster=detached(rosterInput),request=detached(requestInput),previous=previousInput?detached(previousInput):null;
 validateChoiceDungeonRosterReviewV2(roster);
 if(!id(request.nodeId)||!Number.isSafeInteger(request.encounterRevision)||request.encounterRevision<1||!Number.isSafeInteger(request.stateRevision)||request.stateRevision<1||
  !id(request.contentVersion)||!id(request.balanceVersion)||(request.encounter as CombatInput).initialPlayerState!==undefined||request.encounter.enemyDamageProfile!==undefined)return fail('room_scope');
 if(previous){
  const {digest:prior,...body}=previous;
  if(previous.schema!=='choice-dungeon-room-review-v1'||!hash(prior)||digest(body)!==prior||previous.runId!==roster.runId||previous.rosterDigest!==roster.digest||!previous.victory||previous.reason!=='victory'||
   previous.encounterRevision+1!==request.encounterRevision||previous.stateRevision>=request.stateRevision||previous.nodeId===request.nodeId)return fail('previous_room');
 }else if(request.encounterRevision!==1)return fail('first_room');
 const input:CombatInput={...request.encounter,players:roster.members.map(m=>m.actor)};
 const roomDigest=digest({runId:roster.runId,request});
 let compiledDigest='',effectDigest='';
 const prepared=prepareChoicePartyRoomReviewV2(input,roster.members.map(m=>m.source),request.enemies,roster.members.map(m=>m.normalization),previous?.carry,
  proof=>{
   compiledDigest=proof.compiledDigest;effectDigest=proof.effectDigest;
   return verify({rosterDigest:roster.digest,previousReceiptDigest:previous?.digest??null,roomDigest,compiledDigest,effectDigest,normalizationDigest:proof.normalizationDigest})===true;
  },true);
 const binding=reviewPartyV2RunBinding({runId:roster.runId,nodeId:request.nodeId,encounterRevision:request.encounterRevision,stateRevision:request.stateRevision,contentVersion:request.contentVersion,balanceVersion:request.balanceVersion,
  seed:prepared.input.seed,readyCheck:roster.readyCheck,frozenRoster:roster.members.map(m=>m.loadout),actorCharacterIds:Object.fromEntries(roster.members.map(m=>[m.actor.id,m.characterId])),combatInput:prepared.input}).binding;
 const sync=issueChoicePartySyncReviewV2(prepared.input,prepared.authority,roster.members.map(m=>m.source),{mode:'dungeon',bindingDigest:digest({binding,rosterDigest:roster.digest,roomDigest})},(_binding,compiled)=>compiled===compiledDigest,true);
 const combat=simulateCombatWithServerAuthoritiesV2(prepared.input,{choice:prepared.authority,partySync:sync.authority,aiPolicy:'tactical'});
 const carry=persistentPlayerState(combat);
 const body={schema:'choice-dungeon-room-review-v1' as const,runId:roster.runId,rosterDigest:roster.digest,nodeId:request.nodeId,encounterRevision:request.encounterRevision,stateRevision:request.stateRevision,inputDigest:compiledDigest,effectDigest,previousReceiptDigest:previous?.digest??null,victory:combat.victory,reason:combat.reason,durationMs:combat.durationMs,eventDigest:digest(combat.events),carry};
 const receipt:ChoiceDungeonRoomReceiptV2={...body,digest:digest(body)};
 return {combat,binding,receipt,releaseReady:false as const,canGrantRewards:false as const,canPersistState:false as const};
}
