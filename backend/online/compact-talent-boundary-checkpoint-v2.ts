/** Private enemy-boundary checkpoint contract. No DB write, client input,
 * signature or reward authority. Only the server-owned transaction/store
 * may supply a receipt; matching a digest is not authentication. */
import type {GameState} from '../../apps/mobile/src/core/types';
import {issueTalentAuthorityDraft,readTalentAuthorityDraft,type TalentAllocationDraft} from '../src/server/combat/v2/stat-tree-talent-authority-draft';
import {checkpointDigestDraft,type TalentCheckpointNodeDraft} from '../src/server/combat/v2/stat-tree-talent-checkpoint-contract-draft';
export const COMPACT_TALENT_BOUNDARY_SCHEMA_V2='compact-talent-boundary-v2.0.5-review-1' as const;
type Scope=Omit<TalentAllocationDraft,'encounterId'>;
export type CompactTalentBoundaryBindingV2=Readonly<{accountId:string;characterId:string;sessionStartedAtMs:number;claimAtMs:number;nextEncounter:number;gameRevision:number;buildRevision:number;buildDigest:string;stateDigest:string}>;
export type CompactTalentBoundaryCheckpointV2=Readonly<CompactTalentBoundaryBindingV2&{schema:typeof COMPACT_TALENT_BOUNDARY_SCHEMA_V2;receiptId:string;previousReceiptId:string|null;nodes:readonly TalentCheckpointNodeDraft[]}>;
const fail=(s:string):never=>{throw Error('compact_talent_boundary_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&s.length>0&&s.length<=160&&s.trim()===s;
const integer=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const record=(o:unknown):o is Record<string,unknown>=>!!o&&typeof o==='object'&&!Array.isArray(o);
const exact=(o:Record<string,unknown>,keys:readonly string[])=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
function checkScope(scope:Scope,state:GameState,version:number):CompactTalentBoundaryBindingV2{
 if(process.env.NODE_ENV==='production')return fail('private');
 const a=state.activity,c=state.character,f=a?.soloHuntTreeV2;
 if(!c||a?.kind!=='combat'||a.guardCheckpointReviewV2||a.pendingSoloHuntTreeV2||!f?.compactSkills||f.compactSkills.classId!==scope.classId||c.classId!==scope.classId||c.id!==scope.characterId||
  f.accountId!==scope.accountId||state.account.longTermAccountScopeId!==scope.accountId||f.characterId!==scope.characterId||f.buildRevision!==scope.revision||
  !integer(version)||version<1||!integer(a.startedAtMs)||!integer(a.lastClaimAtMs)||a.lastClaimAtMs<a.startedAtMs||
  !integer(a.sessionKills??0)||(a.progressFraction??0)!==0||!Number.isFinite(c.currentHp)||c.currentHp<=1)return fail('scope');
 issueTalentAuthorityDraft({...scope,encounterId:'compact-boundary-validation'});
 return Object.freeze({accountId:scope.accountId,characterId:scope.characterId,sessionStartedAtMs:a.startedAtMs,claimAtMs:a.lastClaimAtMs,nextEncounter:a.sessionKills??0,gameRevision:version,buildRevision:scope.revision,
  buildDigest:checkpointDigestDraft({classId:scope.classId,policyVersion:scope.policyVersion,selectedNodeIds:[...scope.selectedNodeIds].sort(),frozen:f}),
  // Canonicalize persisted JSON first (array undefined becomes null).
  stateDigest:checkpointDigestDraft(JSON.parse(JSON.stringify(state)))});
}
export function validateCompactTalentBoundaryV2(raw:unknown,scope:Scope,state:GameState,version:number):CompactTalentBoundaryCheckpointV2{
 const b=checkScope(scope,state,version);
 if(!record(raw)||!exact(raw,['schema',...Object.keys(b),'receiptId','previousReceiptId','nodes'])||raw.schema!==COMPACT_TALENT_BOUNDARY_SCHEMA_V2||
  Object.entries(b).some(([k,v])=>raw[k]!==v)||!id(raw.receiptId)||(raw.previousReceiptId!==null&&(!id(raw.previousReceiptId)||raw.previousReceiptId===raw.receiptId))||!Array.isArray(raw.nodes))return fail('binding');
 const rows=readTalentAuthorityDraft(issueTalentAuthorityDraft({...scope,encounterId:'compact-boundary-validation'})).talents;
 if(raw.nodes.length!==rows.length||new Set(raw.nodes.map(n=>record(n)?n.nodeId:null)).size!==rows.length)return fail('nodes');
 for(const rule of rows){
  const n=raw.nodes.find(x=>record(x)&&x.nodeId===rule.nodeId);
  if(!record(n)||!exact(n,['nodeId','remainingMs','used'])||!integer(n.remainingMs)||n.remainingMs>rule.cooldownMs||typeof n.used!=='boolean'||n.used&&rule.action!=='survive_at_one_hp')return fail('nodes');
 }
 return structuredClone(raw) as CompactTalentBoundaryCheckpointV2;
}
export function createCompactTalentBoundaryV2(scope:Scope,state:GameState,version:number,receiptId:string,previousReceiptId:string|null,nodes:readonly TalentCheckpointNodeDraft[]){
 const b=checkScope(scope,state,version);
 return validateCompactTalentBoundaryV2({schema:COMPACT_TALENT_BOUNDARY_SCHEMA_V2,...b,receiptId,previousReceiptId,nodes},scope,state,version);
}
/** Store transaction must CAS the previous receipt and state version before
 * accepting a new receipt. This function validates the immediate successor,
 * never decides whether a client is authorized to receive a reward. */
export function validateCompactTalentBoundaryAdvanceV2(previous:CompactTalentBoundaryCheckpointV2,next:CompactTalentBoundaryCheckpointV2){
 if(previous.accountId!==next.accountId||previous.characterId!==next.characterId||previous.sessionStartedAtMs!==next.sessionStartedAtMs||previous.buildDigest!==next.buildDigest||previous.buildRevision!==next.buildRevision||
  next.previousReceiptId!==previous.receiptId||next.receiptId===previous.receiptId||next.gameRevision!==previous.gameRevision+1||next.claimAtMs<=previous.claimAtMs||next.nextEncounter<=previous.nextEncounter)return fail('advance');
 for(const n of previous.nodes)if(n.used&&!next.nodes.find(x=>x.nodeId===n.nodeId)?.used)return fail('advance');
 return next;
}
