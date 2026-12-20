/** Unmounted private API boundary. No live route registration.
 * Authenticate must verify the bearer with the actual auth provider.
 * Eligibility must be server-owned; a client flag is never sufficient. */
import {readChoiceAllocationV2,mutateChoiceAllocationV2,type ChoiceMutationRequestV2,type TrustedChoiceTransactionPortV2} from './choice-allocation-service';
import {projectConstellationViewV2} from './stat-tree-constellation-view';
import {CHOICE_POLICY_VERSION} from './choice-progression-engine-authority';
import type {ChoiceAllocationViewV2} from './choice-allocation-service';
const projectChoiceTreeV2=(view:ChoiceAllocationViewV2)=>projectConstellationViewV2(view.row,view.combatLevel,view.busy);
type Projection=ReturnType<typeof projectChoiceTreeV2>;
type Result={status:200;body:{ok:true;tree:Projection;receiptRevision?:number}}|{status:number;body:{ok:false;error:string;definitive:boolean}};
export interface ChoiceApiDependenciesV2{
 readonly store:TrustedChoiceTransactionPortV2;
 readonly enabled:()=>boolean;
 readonly authenticate:(bearer:string)=>Promise<{accountId:string}|null>;
 readonly eligible:(accountId:string)=>Promise<boolean>;
}
const error=(status:number,code:string,definitive:boolean):Result=>({status,body:{ok:false,error:code,definitive}});
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
function record(x:unknown):x is Record<string,unknown>{return !!x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;}
const exact=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
function parseCommand(body:unknown):ChoiceMutationRequestV2|null{
 if(!record(body)||!exact(body,['characterId','policyVersion','expectedRevision','requestId','operation'])||!id(body.characterId)||!id(body.requestId)||body.policyVersion!==CHOICE_POLICY_VERSION||typeof body.expectedRevision!=='number'||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<0)return null;
 const op=body.operation;
 if(!record(op))return null;
 const common={characterId:body.characterId,policyVersion:body.policyVersion,expectedRevision:body.expectedRevision,requestId:body.requestId};
 if(op.kind==='reset'&&exact(op,['kind']))return {...common,operation:{kind:'reset'}};
 if((op.kind==='allocate'||op.kind==='refund')&&exact(op,['kind','nodeId'])&&id(op.nodeId))return {...common,operation:{kind:op.kind,nodeId:op.nodeId}};
 return null;
}
export async function handlePrivateChoiceRequestV2(deps:ChoiceApiDependenciesV2,authorization:string|undefined,body:unknown):Promise<Result>{
 // Disabled requests never touch auth or storage. Recheck after authentication.
 if(deps.enabled()!==true)return error(404,'feature_disabled',false);
 if(typeof authorization!=='string'||authorization.length>8192||!/^Bearer [^\s]+$/.test(authorization))return error(401,'auth_required',false);
 let session:{accountId:string}|null;
 try{session=await deps.authenticate(authorization.slice(7));}catch{return error(503,'auth_unavailable',false);}
 if(!session||!id(session.accountId))return error(401,'auth_required',false);
 const account=session.accountId;
 let committed=false;
 try{
  if(deps.enabled()!==true||await deps.eligible(account)!==true)return error(404,'feature_disabled',false);
  if(deps.enabled()!==true)return error(404,'feature_disabled',false);
  if(record(body)&&exact(body,['characterId'])&&id(body.characterId)){
   return {status:200,body:{ok:true,tree:projectChoiceTreeV2(await readChoiceAllocationV2(deps.store,account,body.characterId))}};
  }
  const command=parseCommand(body);
  if(!command)return error(400,'invalid_command',true);
  const receipt=await mutateChoiceAllocationV2(deps.store,account,command);committed=true;
  // A replay can refer to an older commit. Always return current authorized
  // projection, not historical legal actions from the idempotency receipt.
  const current=await readChoiceAllocationV2(deps.store,account,command.characterId);
  return {status:200,body:{ok:true,receiptRevision:receipt.row.revision,tree:projectChoiceTreeV2(current)}};
 }catch(e){
  if(committed)return error(503,'choice_readback_unavailable',false);
  const code=e instanceof Error?e.message:'';
  if(['choice_sql_ownership_or_character','choice_allocation_ownership'].includes(code))return error(404,'character_unavailable',false);
  if(['choice_allocation_stale_revision','choice_allocation_request_id_conflict','choice_allocation_encounter_active','choice_allocation_node_unavailable','choice_allocation_refund_disconnect_or_missing','choice_allocation_empty_reset','choice_allocation_migration_required'].includes(code))return error(409,code.slice('choice_allocation_'.length),true);
  // Unknown failures include uncertain commit or readback. Do not clear the
  // durable request; retry with the exact same ID. No database details leak.
  return error(503,'choice_unavailable',false);
 }
}
