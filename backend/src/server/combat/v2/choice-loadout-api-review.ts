/** Private, unmounted review API. Only existing preset activation and tree
 * editing and explicit empty-slot creation are exposed. */
import {parseLoadoutGearV2} from './choice-loadout-gear-review';
import {parseLoadoutSkillsV2} from './choice-loadout-skills-review';
import {parseLoadoutExtrasV2} from './choice-loadout-extras-review';
import {CHOICE_POLICY_VERSION} from './choice-progression-engine-authority';
import type {transactionalChoiceLoadoutsV2} from './choice-loadout-sql-review';
import type {ChoiceLoadoutMutationV2} from './choice-loadout-review';
import type {projectChoiceLoadoutsV2} from './choice-loadout-view-review';
type Store=ReturnType<typeof transactionalChoiceLoadoutsV2>;
type View=ReturnType<typeof projectChoiceLoadoutsV2>;
type Reply={status:200;body:{ok:true;view:View;receiptRevision:number|null}}|{status:number;body:{ok:false;error:string;definitive:boolean}};
type Deps={store:Store;policyVersion?:string;enabled:()=>boolean;authenticate:(token:string)=>Promise<{accountId:string}|null>;eligible:(accountId:string)=>Promise<boolean>};
const error=(status:number,code:string,definitive=false):Reply=>({status,body:{ok:false,error:code,definitive}});
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const exact=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(x);
export async function handlePrivateChoiceLoadoutV2(deps:Deps,authorization:string|undefined,body:unknown):Promise<Reply>{
 try{
  if(deps.enabled()!==true)return error(404,'feature_disabled');
  if(typeof authorization!=='string'||authorization.length>8192||!/^Bearer [^\s]+$/.test(authorization))return error(401,'auth_required');
  const session=await deps.authenticate(authorization.slice(7));
  if(!session||!id(session.accountId))return error(401,'auth_required');
  if(deps.enabled()!==true||await deps.eligible(session.accountId)!==true||deps.enabled()!==true)return error(404,'feature_disabled');
  if(!record(body)||!id(body.characterId))return error(400,'invalid_command',true);
  if(body.policyVersion!==(deps.policyVersion??CHOICE_POLICY_VERSION))return error(409,'policy_changed'); // preserve an uncertain old receipt
  if(exact(body,['characterId','policyVersion'])){
   const result=await deps.store.read(session.accountId,body.characterId);
   if(result.view.version!==body.policyVersion)return error(409,'policy_changed');
   return {status:200,body:{ok:true,view:result.view,receiptRevision:null}};
  }
  if(!exact(body,['characterId','policyVersion','requestId','request'])||!id(body.requestId)||!record(body.request))return error(400,'invalid_command',true);
  const r=body.request;
  if((r.slot!==0&&r.slot!==1)||typeof r.expectedRevision!=='number'||!Number.isSafeInteger(r.expectedRevision)||r.expectedRevision<0)return error(400,'invalid_command',true);
  const common={slot:r.slot as 0|1,expectedRevision:r.expectedRevision};
  let request:ChoiceLoadoutMutationV2;
  if(r.action==='activate'&&exact(r,['action','slot','expectedRevision']))request={...common,action:'activate'};
  else if(r.action==='create'&&exact(r,['action','slot','expectedRevision','name','skills','gear'])){
   if(typeof r.name!=='string'||r.name.trim().length<1||r.name.trim().length>28)return error(400,'invalid_command',true);
   const skills=parseLoadoutSkillsV2(r.skills),gear=parseLoadoutGearV2(r.gear);
   if(!skills||!gear)return error(400,'invalid_command',true);
   request={...common,action:'create',name:r.name,selected:{...skills,equipment:gear}};
  }
  else if(r.action==='rename'&&exact(r,['action','slot','expectedRevision','name'])){
   if(typeof r.name!=='string'||r.name.trim().length<1||r.name.trim().length>28)return error(400,'invalid_command',true);
   request={...common,action:'rename',name:r.name};
  }
  else if(r.action==='gear'&&exact(r,['action','slot','expectedRevision','selected'])){
   const selected=parseLoadoutGearV2(r.selected);if(!selected)return error(400,'invalid_command',true);
   request={...common,action:'gear',selected};
  }
  else if(r.action==='skills'&&exact(r,['action','slot','expectedRevision','selected'])){
   const selected=parseLoadoutSkillsV2(r.selected);if(!selected)return error(400,'invalid_command',true);
   request={...common,action:'skills',selected};
  }
  else if(r.action==='extras'&&exact(r,['action','slot','expectedRevision','selected'])){
   const selected=parseLoadoutExtrasV2(r.selected);if(!selected)return error(400,'invalid_command',true);
   request={...common,action:'extras',selected};
  }
  else if(r.action==='tree_route'&&exact(r,['action','slot','expectedRevision','nodeIds'])){
   if(!Array.isArray(r.nodeIds)||!r.nodeIds.length||r.nodeIds.length>59||r.nodeIds.some(n=>!id(n))||new Set(r.nodeIds).size!==r.nodeIds.length)return error(400,'invalid_command',true);
   request={...common,action:'tree_route',nodeIds:[...r.nodeIds]};
  }
  else if(r.action==='tree'&&exact(r,['action','slot','expectedRevision','operation'])&&record(r.operation)){
   const op=r.operation;
   if(op.kind==='reset'&&exact(op,['kind']))request={...common,action:'tree',operation:{kind:'reset'}};
   else if((op.kind==='allocate'||op.kind==='refund')&&exact(op,['kind','nodeId'])&&id(op.nodeId))request={...common,action:'tree',operation:{kind:op.kind,nodeId:op.nodeId}};
   else return error(400,'invalid_command',true);
  }else return error(400,'invalid_command',true);
  const result=await deps.store.mutate(session.accountId,body.characterId,body.requestId,request,body.policyVersion as string);
  return {status:200,body:{ok:true,view:result.view,receiptRevision:result.receiptRevision}};
 }catch(e){
  const code=e instanceof Error?e.message:'';
  if(code==='choice_loadout_sql_ownership'||code==='choice_loadout_ownership')return error(404,'character_unavailable');
  if(['choice_loadout_busy','choice_loadout_stale_revision','choice_loadout_slot_locked','choice_loadout_slot_occupied','choice_loadout_create_validation','choice_loadout_empty_slot','choice_loadout_tree_invalid','choice_loadout_duplicate_node','choice_loadout_missing_node','choice_loadout_empty_reset','choice_loadout_sql_request_id_conflict','choice_loadout_empty_build_slot','choice_loadout_extras_invalid','choice_loadout_extras_unresolved','choice_loadout_faith_not_unlocked','choice_loadout_pet_not_owned','choice_loadout_companion_not_owned','choice_loadout_companion_busy','choice_loadout_skills_invalid','choice_loadout_skills_validation','choice_loadout_gear_invalid','choice_loadout_gear_hands','choice_loadout_gear_validation'].includes(code))return error(409,code,true);
  // The response stays deliberately opaque, but swallowing the cause entirely
  // left every unexpected failure undiagnosable: a staging or production 503
  // carried no record of which guard threw. Record the code server-side only.
  console.error('choice_loadout_unavailable',code||'unknown');
  return error(503,'loadout_unavailable'); // uncertain commit / unknown error, retain request
 }
}
