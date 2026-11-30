/** Private 2.0 allocation transaction contract. No production route or database adapter.
 * The trusted port MUST lock/re-read the character and allocation, verify ownership
 * and active encounter state, and commit the new row + receipt in one transaction.
 * Never accept a client-supplied level, class, wallet, point count or stat effect. */
import {CHOICE_POLICY_VERSION,classChoiceTreeV2,compileChoiceNodesV2,type ChoicePlayerSource} from './choice-progression-engine-authority';
import type {ClassIdV2} from './build-contract';
export interface ChoiceIdentityV2 {
 readonly accountId:string;readonly characterId:string;readonly classId:ClassIdV2;
 readonly combatLevel:number;readonly busy:boolean;
}
export interface ChoiceAllocationRowV2 {
 readonly accountId:string;readonly characterId:string;readonly classId:ClassIdV2;
 readonly policyVersion:string;readonly revision:number;readonly selectedNodeIds:readonly string[];
}
export type ChoiceOperationV2 =
 {readonly kind:'allocate'|'refund';readonly nodeId:string}|
 {readonly kind:'reset'};
export interface ChoiceMutationRequestV2{
 readonly characterId:string;readonly policyVersion:string;readonly expectedRevision:number;
 readonly requestId:string;readonly operation:ChoiceOperationV2;
}
export interface ChoiceAllocationViewV2 {
 readonly row:ChoiceAllocationRowV2;readonly combatLevel:number;readonly pointsTotal:number;
 readonly pointsSpent:number;readonly pointsAvailable:number;readonly effects:Readonly<Record<string,number>>;
 readonly availableNodeIds:readonly string[];readonly refundableNodeIds:readonly string[];
 readonly resetAllowed:boolean;readonly busy:boolean;
}
export interface ChoiceReceiptV2 {
 readonly requestId:string;readonly fingerprint:string;readonly view:ChoiceAllocationViewV2;
}
export type ChoiceTransactionDecisionV2<T> =
 {readonly result:T;readonly write?:never;readonly receipt?:never}|
 {readonly result:T;readonly write:ChoiceAllocationRowV2;readonly receipt:ChoiceReceiptV2};
export interface LockedChoiceStateV2{
 readonly identity:ChoiceIdentityV2;readonly allocation?:ChoiceAllocationRowV2;
 readonly receipt?:ChoiceReceiptV2;
}
export interface TrustedChoiceTransactionPortV2{
 /** Implement with authoritative account auth, per-character transaction lock,
  * server-owned combat level and busy state, unique account/character/request
  * receipt key and atomic row+receipt commit. Failed callbacks commit nothing.
  * A retry returns the prior receipt; no currency or XP side effects. */
 transact<T>(accountId:string,characterId:string,requestId:string|null,
  decide:(state:LockedChoiceStateV2)=>ChoiceTransactionDecisionV2<T>):Promise<T>;
}
function fail(reason:string):never{throw Error('choice_allocation_'+reason);}
const validId=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const frozenRow=(r:ChoiceAllocationRowV2):ChoiceAllocationRowV2=>Object.freeze({...r,selectedNodeIds:Object.freeze([...r.selectedNodeIds].sort())});
function readRow(identity:ChoiceIdentityV2,existing?:ChoiceAllocationRowV2):ChoiceAllocationRowV2{
 if(!validId(identity.accountId)||!validId(identity.characterId)||!Number.isSafeInteger(identity.combatLevel)||identity.combatLevel<1||identity.combatLevel>100||typeof identity.busy!=='boolean')fail('identity');
 const row=existing??{accountId:identity.accountId,characterId:identity.characterId,classId:identity.classId,policyVersion:CHOICE_POLICY_VERSION,revision:0,selectedNodeIds:[]};
 if(row.accountId!==identity.accountId||row.characterId!==identity.characterId||row.classId!==identity.classId||
  !Number.isSafeInteger(row.revision)||row.revision<0||!Array.isArray(row.selectedNodeIds))fail('row_identity');
 if(row.policyVersion!==CHOICE_POLICY_VERSION)fail('migration_required');
 compileChoiceNodesV2(row.classId,identity.combatLevel,row.selectedNodeIds);
 return frozenRow(row);
}
function reachableRefund(classId:ClassIdV2,level:number,ids:readonly string[],remove:string):boolean{
 try{compileChoiceNodesV2(classId,level,ids.filter(x=>x!==remove));return true;}catch{return false;}
}
export function makeView(identity:ChoiceIdentityV2,row:ChoiceAllocationRowV2):ChoiceAllocationViewV2{
 const selected=new Set(row.selectedNodeIds),tree=classChoiceTreeV2(row.classId),by=new Map(tree.nodes.map(n=>[n.id,n]));
 const pointsTotal=identity.combatLevel-1,frontier=new Set(tree.roots);
 for(const id of selected)for(const neighbor of by.get(id)!.neighbors)frontier.add(neighbor);
 const available=identity.busy||selected.size>=pointsTotal?[]:[...frontier].filter(id=>!selected.has(id)).sort();
 const refundable=identity.busy?[]:[...selected].filter(id=>reachableRefund(row.classId,identity.combatLevel,row.selectedNodeIds,id)).sort();
 return Object.freeze({row,combatLevel:identity.combatLevel,pointsTotal,pointsSpent:selected.size,pointsAvailable:pointsTotal-selected.size,
 effects:compileChoiceNodesV2(row.classId,identity.combatLevel,row.selectedNodeIds),
 availableNodeIds:Object.freeze(available),refundableNodeIds:Object.freeze(refundable),resetAllowed:!identity.busy&&selected.size>0,busy:identity.busy});
}
function bound(state:LockedChoiceStateV2,accountId:string,characterId:string){
 if(!state?.identity||state.identity.accountId!==accountId||state.identity.characterId!==characterId)fail('ownership');
 return readRow(state.identity,state.allocation);
}
export async function readChoiceAllocationV2(port:TrustedChoiceTransactionPortV2,authenticatedAccountId:string,characterId:string):Promise<ChoiceAllocationViewV2>{
 if(!validId(authenticatedAccountId)||!validId(characterId))fail('identity');
 return port.transact(authenticatedAccountId,characterId,null,state=>({result:makeView(state.identity,bound(state,authenticatedAccountId,characterId))}));
}
export async function mutateChoiceAllocationV2(port:TrustedChoiceTransactionPortV2,authenticatedAccountId:string,request:ChoiceMutationRequestV2):Promise<ChoiceAllocationViewV2>{
 if(!validId(authenticatedAccountId)||!request||!validId(request.characterId)||!validId(request.requestId)||
  !Number.isSafeInteger(request.expectedRevision)||request.expectedRevision<0||request.policyVersion!==CHOICE_POLICY_VERSION)fail('request');
 const incoming=request.operation;
 const op=incoming&&incoming.kind==='reset'?Object.freeze({kind:'reset' as const}):incoming?Object.freeze({...incoming}):incoming;
 if(!op||!['allocate','refund','reset'].includes(op.kind)||op.kind!=='reset'&&!validId(op.nodeId))fail('operation');
 const {characterId,requestId,expectedRevision,policyVersion}=request;
 const fingerprint=JSON.stringify([characterId,policyVersion,expectedRevision,op.kind,op.kind==='reset'?null:op.nodeId]);
 return port.transact(authenticatedAccountId,characterId,requestId,state=>{
  const row=bound(state,authenticatedAccountId,characterId);
  if(state.receipt){
   if(state.receipt.requestId!==requestId||state.receipt.fingerprint!==fingerprint||state.receipt.view.row.accountId!==authenticatedAccountId||state.receipt.view.row.characterId!==characterId||state.receipt.view.row.policyVersion!==policyVersion)fail('request_id_conflict');
   return {result:state.receipt.view};
  }
  if(row.revision!==expectedRevision)fail('stale_revision');
  if(state.identity.busy)fail('encounter_active');
  const view=makeView(state.identity,row),selected=new Set(row.selectedNodeIds);
  if(op.kind==='allocate'){
   if(!view.availableNodeIds.includes(op.nodeId))fail('node_unavailable');
   selected.add(op.nodeId);
  }else if(op.kind==='refund'){
   if(!view.refundableNodeIds.includes(op.nodeId))fail('refund_disconnect_or_missing');
   selected.delete(op.nodeId);
  }else{
   if(!view.resetAllowed)fail('empty_reset');
   selected.clear();
  }
  if(row.revision>=Number.MAX_SAFE_INTEGER)fail('revision_overflow');
  const next=frozenRow({...row,revision:row.revision+1,selectedNodeIds:[...selected]});
  const result=makeView(state.identity,next);
  return {result,write:next,receipt:Object.freeze({requestId,fingerprint,view:result})};
 });
}
/** Only call with a locked, authenticated server read; never from a client view.
 * A fresh, unallocated character has storage revision 0; encounter source
 * revisions start at 1. Keep the two concepts explicitly distinct. */
export function choiceCombatSourceFromLockedStateV2(actorId:string,state:LockedChoiceStateV2):ChoicePlayerSource{
 if(!validId(actorId))fail('identity');
 const row=readRow(state.identity,state.allocation);
 if(row.revision>=Number.MAX_SAFE_INTEGER)fail('revision_overflow');
 return Object.freeze({actorId,accountId:row.accountId,characterId:row.characterId,classId:row.classId,
 level:state.identity.combatLevel,revision:row.revision+1,policyVersion:row.policyVersion,selectedNodeIds:row.selectedNodeIds});
}
