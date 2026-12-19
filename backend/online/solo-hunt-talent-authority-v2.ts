/** Production ordinary-hunt talent adapter for 2.0.6.
 *
 * Scope comes exclusively from the allocation frozen onto the activity when
 * the hunt started (or backfilled at an enemy boundary). Nothing here reads a
 * request body, and nothing here consults the character's *current* build: a
 * late claim settles the hunt the player actually started, not the one they
 * are holding now. The caller owns the release gate; this module refuses to
 * run at all unless it is passed as true.
 *
 * Only ordinary (non-boss) compact hunts are in scope. Party and ally talent
 * execution, enemy kits, the equipment runtime and the general encounter
 * engine remain out of this lane entirely.
 */
import type {GameState} from '../../apps/mobile/src/core/types';
import type {SoloTalentRuntimeV2,SoloTalentRuntimeFactoryV2} from '../../apps/mobile/src/core/game';
import {SOLO_TALENT_CHECKPOINT_SCHEMA_V2,soloTalentCheckpointMatchesV2,type SoloTalentCheckpointV2,type SoloTalentCheckpointNodeV2} from '../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import {MONSTERS} from '../../apps/mobile/src/content/monsters';
import {createSoloHuntTalentIntentEngineV2,type SoloHuntTalentScopeV2} from './solo-hunt-talent-engine-v2';
import {CONSTELLATION_POLICY_VERSION_V2} from '../src/server/combat/v2/stat-tree-constellation-authority';
import type {ClassIdV2} from '../src/server/combat/v2/build-contract';

/** Independent 2.0.6 release gate. Both inputs are server configuration read
 * from the environment in edge.ts, never from a save or a client payload. */
export type SoloTalentAuthorityServicesV2=Readonly<{
 /** SOLO_TALENT_AUTHORITY, and only with a live solo Stat Tree authority. */
 soloTalentAuthority?:boolean;
 /** The same active-from timestamp the frozen stat lane uses. */
 soloStatTreeAuthorityFromMs?:number;
 /** The compact skill compiler must be genuinely present in this bundle. */
 compactSkillTreeAuthorityFromMs?:number;
}>;

/** True only when every independent condition holds at this server clock.
 * A stale deployment secret alone must not switch talents on. */
export function soloTalentAuthorityActiveV2(services:SoloTalentAuthorityServicesV2,serverNow=Date.now()):boolean{
 if(services.soloTalentAuthority!==true)return false;
 const solo=services.soloStatTreeAuthorityFromMs,compact=services.compactSkillTreeAuthorityFromMs;
 if(!Number.isSafeInteger(solo)||solo!<=0||!Number.isFinite(serverNow)||serverNow<solo!)return false;
 return Number.isSafeInteger(compact)&&compact!>0&&serverNow>=compact!;
}

const node=(row:SoloTalentCheckpointNodeV2):SoloTalentCheckpointNodeV2=>({nodeId:row.nodeId,remainingMs:row.remainingMs,used:row.used});

/** Resolve the frozen talent scope of the hunt this state is in the middle of.
 * Returns undefined — never throws — whenever the hunt is simply out of scope,
 * because an ordinary hunt without talents is the overwhelmingly common case
 * and must settle exactly as it does today. */
export function frozenSoloHuntTalentScopeV2(state:GameState,accountId?:string):(SoloHuntTalentScopeV2&{sessionStartedAtMs:number;claimAtMs:number;buildRevision:number})|undefined{
 const a=state.activity,c=state.character,frozen=a?.kind==='combat'?a.soloHuntTreeV2:undefined;
 if(!c||a?.kind!=='combat'||!frozen?.compactSkills||!frozen.talentAllocation)return undefined;
 // The same scope the frozen stat lane enforces, plus the ordinary-hunt limit.
 if(a.guardCheckpointReviewV2||a.pendingSoloHuntTreeV2)return undefined;
 if(!MONSTERS.some(m=>m.id===a.targetId&&!m.boss))return undefined;
 const scopeId=state.account.longTermAccountScopeId;
 if(!scopeId||frozen.accountId!==scopeId||frozen.characterId!==c.id||(accountId!==undefined&&accountId!==scopeId))return undefined;
 const allocation=frozen.talentAllocation;
 // Only the policy this server actually compiles. An older frozen policy
 // version settles without talents rather than against today's catalogue.
 if(allocation.policyVersion!==CONSTELLATION_POLICY_VERSION_V2||allocation.classId!==c.classId)return undefined;
 if(!Number.isSafeInteger(frozen.buildRevision)||frozen.buildRevision<1)return undefined;
 if(!Number.isSafeInteger(a.startedAtMs)||!Number.isSafeInteger(a.lastClaimAtMs)||a.lastClaimAtMs<a.startedAtMs)return undefined;
 return {accountId:scopeId,characterId:c.id,actorId:c.id,classId:allocation.classId as ClassIdV2,
  level:allocation.level,revision:frozen.buildRevision,policyVersion:allocation.policyVersion,
  selectedNodeIds:allocation.selectedNodeIds,sessionStartedAtMs:a.startedAtMs,claimAtMs:a.lastClaimAtMs,
  buildRevision:frozen.buildRevision};
}

/** Build one runtime for one settlement preview.
 *
 * Each call restores from the persisted checkpoint, so previews of the same
 * interval at different candidate clocks never share mutable state. The
 * checkpoint is carried only when it still belongs to this exact hunt, build
 * revision and node selection; otherwise the hunt starts talents clean rather
 * than inheriting cooldowns or a consumed survival from a different build. */
function createSoloHuntTalentRuntimeV2(state:GameState,accountId?:string):SoloTalentRuntimeV2|undefined{
 const scope=frozenSoloHuntTalentScopeV2(state,accountId);
 if(!scope)return undefined;
 const a=state.activity!;
 const stored=a.soloTalentCheckpointV2;
 const usable=soloTalentCheckpointMatchesV2(stored,{accountId:scope.accountId,characterId:scope.characterId,
  buildRevision:scope.buildRevision,sessionStartedAtMs:scope.sessionStartedAtMs,selectedNodeIds:scope.selectedNodeIds})&&
  // A checkpoint from a different point on the hunt clock is stale, not a
  // continuation: the settlement it describes was never committed.
  stored!.claimAtMs===scope.claimAtMs&&stored!.nextEncounter===(a.sessionKills??0);
 let engine;
 try{
  engine=usable
   ?createSoloHuntTalentIntentEngineV2(scope,{atMs:stored!.claimAtMs,nextEncounter:stored!.nextEncounter,nodes:stored!.nodes.map(node)})
   :createSoloHuntTalentIntentEngineV2(scope);
 }catch{
  // A frozen allocation the current catalogue cannot compile settles without
  // talents. Failing the whole claim would strand the hunt instead.
  return undefined;
 }
 const checkpointAt=(atMs:number,nextEncounter:number):SoloTalentCheckpointV2=>{
  const settledAt=Math.max(Math.round(atMs),scope.claimAtMs);
  return {schema:SOLO_TALENT_CHECKPOINT_SCHEMA_V2,accountId:scope.accountId,characterId:scope.characterId,
   buildRevision:scope.buildRevision,sessionStartedAtMs:scope.sessionStartedAtMs,claimAtMs:settledAt,
   nextEncounter,selectedNodeIds:[...scope.selectedNodeIds],
   nodes:engine!.boundaryNodes(settledAt).map(node)};
 };
 return {observe:engine.observe,beforeIncoming:engine.beforeIncoming,recovery:engine.recovery,outgoing:engine.outgoing,checkpointAt};
}

/** The factory handed to claimActivity. Returns undefined for every hunt out
 * of scope, which leaves settlement byte-for-byte as it is today. */
export function soloHuntTalentRuntimeFactoryV2(services:SoloTalentAuthorityServicesV2,accountId:string,serverNow=Date.now()):SoloTalentRuntimeFactoryV2|undefined{
 if(!soloTalentAuthorityActiveV2(services,serverNow))return undefined;
 return (state:GameState)=>createSoloHuntTalentRuntimeV2(state,accountId);
}
