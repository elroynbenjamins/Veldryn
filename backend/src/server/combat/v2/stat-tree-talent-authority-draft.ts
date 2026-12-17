/** Server-side candidate authority; NOT imported by the active engine.
 * Call only with allocation/identity read from the trusted game/loadout store,
 * never an untrusted request body. This validates structural allocation, not
 * database ownership: the future server adapter must perform the read itself.
 */
import type {ClassIdV2} from './build-contract';
import {compileConstellationV2} from './stat-tree-constellation-authority';
import {CONSTELLATION_POLICY_VERSION_V2 as CANDIDATE_MASTERY_POLICY} from './stat-tree-constellation-authority';
import {statTreeV2} from './stat-tree-constellation.generated';
import {type MasteryDraft} from './stat-tree-mastery-draft';
import {MAJOR_TALENT_DRAFTS,majorTalentNodeId} from './stat-tree-major-talent-draft';

export const STAT_TALENT_CANDIDATE_VERSION='stat-tree-talents-2.0.5-major-review-v1' as const;
export type CompiledTalentDraft=Readonly<MasteryDraft & {nodeId:string;sourceId:string}>;
export interface TalentAllocationDraft{
 readonly encounterId:string;readonly actorId:string;readonly characterId:string;readonly accountId:string;
 readonly classId:ClassIdV2;readonly level:number;readonly revision:number;
 readonly policyVersion:string;readonly selectedNodeIds:readonly string[];
}
declare const brand:unique symbol;
export type TalentAuthorityDraft=Readonly<{readonly [brand]:true}>;
export interface TalentAuthoritySnapshotDraft{
 readonly encounterId:string;readonly actorId:string;readonly characterId:string;readonly accountId:string;
 readonly classId:ClassIdV2;readonly revision:number;readonly version:typeof STAT_TALENT_CANDIDATE_VERSION;readonly policyVersion:typeof CANDIDATE_MASTERY_POLICY;
 readonly level:number;readonly selectedNodeIds:readonly string[];
 readonly talents:readonly CompiledTalentDraft[];
}
const issued=new WeakMap<object,TalentAuthoritySnapshotDraft>();
const validId=(s:unknown):s is string=>typeof s==='string'&&s.length>0&&s.length<=160&&s.trim()===s;
const fail=(reason:string):never=>{throw Error('stat_talent_draft_'+reason);};
const catalog:readonly CompiledTalentDraft[]=Object.freeze([
 ...MAJOR_TALENT_DRAFTS.map(row=>({...row,nodeId:majorTalentNodeId(row)})),
].map(row=>Object.freeze({...row,sourceId:'V2_MASTERY:'+row.nodeId})));
if(new Set(catalog.map(row=>row.nodeId)).size!==catalog.length)fail('duplicate_catalog_identity');
/** Private 2.0.5 review: validate against the current saved-build policy.
 * Only Major and bridge talents are issued. Existing Keystones already grant
 * gem effects, so their proposed replacement mechanics must stay unissued.
 * Names are candidate labels; stable IDs and node kinds bind the current graph.
 * No fabricated gem copies, gem ownership or resonance enters this authority.
 */
export function issueTalentAuthorityDraft(input:TalentAllocationDraft):TalentAuthorityDraft{
 if(!validId(input.encounterId)||!validId(input.actorId)||!validId(input.characterId)||!validId(input.accountId)||
  !Number.isSafeInteger(input.revision)||input.revision<1||input.policyVersion!==CANDIDATE_MASTERY_POLICY)fail('identity_or_revision');
 compileConstellationV2(input.classId,input.level,input.selectedNodeIds);
 const tree=statTreeV2(input.classId),selected=new Set(input.selectedNodeIds);
 const talents=catalog.filter(row=>row.classId===input.classId&&selected.has(row.nodeId));
 for(const row of talents){const node=tree.byId.get(row.nodeId);if(!node||node.kind!=='notable'||node.bridge!==row.nodeId.endsWith(':x2'))fail('catalog_identity');}
 const token=Object.freeze({}) as TalentAuthorityDraft;
 issued.set(token,Object.freeze({encounterId:input.encounterId,actorId:input.actorId,characterId:input.characterId,accountId:input.accountId,
  classId:input.classId,revision:input.revision,version:STAT_TALENT_CANDIDATE_VERSION,policyVersion:CANDIDATE_MASTERY_POLICY,level:input.level,selectedNodeIds:Object.freeze([...input.selectedNodeIds].sort()),talents:Object.freeze(talents)}));
 return token;
}
export function readTalentAuthorityDraft(token:TalentAuthorityDraft):TalentAuthoritySnapshotDraft{
 const snapshot=issued.get(token);if(!snapshot)return fail('unissued_authority');return snapshot;
}
